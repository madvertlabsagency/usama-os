import { and, asc, eq, isNull, lte, or, sql } from "drizzle-orm";
import type { Tx } from "@/db/client";
import { businesses, inboxEntries, intelligenceAlerts, notifications, tasks } from "@/db/schema";
import type { ISODate } from "@/lib/dates";

export type NavBusiness = {
  id: string;
  slug: string;
  name: string;
  shortName: string | null;
  aliases: string[];
  accentColor: string;
  secondaryColor: string | null;
  logoAssetId: string | null;
  health: string;
  priority: string | null;
  lifecycleStage: string;
  isConfidential: boolean;
};

export async function listNavBusinesses(tx: Tx, ownerId: string): Promise<NavBusiness[]> {
  return tx
    .select({
      id: businesses.id,
      slug: businesses.slug,
      name: businesses.name,
      shortName: businesses.shortName,
      aliases: businesses.aliases,
      accentColor: businesses.accentColor,
      secondaryColor: businesses.secondaryColor,
      logoAssetId: businesses.logoAssetId,
      health: businesses.health,
      priority: businesses.priority,
      lifecycleStage: businesses.lifecycleStage,
      isConfidential: businesses.isConfidential,
    })
    .from(businesses)
    .where(and(eq(businesses.ownerId, ownerId), isNull(businesses.deletedAt), isNull(businesses.archivedAt)))
    .orderBy(asc(businesses.sortOrder), asc(businesses.name));
}

export type ShellCounts = { inbox: number; alerts: number; notifications: number; today: number };

export async function shellCounts(tx: Tx, ownerId: string, today: ISODate, now = new Date()): Promise<ShellCounts> {
  const [inbox] = await tx
    .select({ n: sql<number>`count(*)::int` })
    .from(inboxEntries)
    .where(and(eq(inboxEntries.ownerId, ownerId), eq(inboxEntries.status, "unprocessed")));
  const [alerts] = await tx
    .select({ n: sql<number>`count(*)::int` })
    .from(intelligenceAlerts)
    .where(and(eq(intelligenceAlerts.ownerId, ownerId), eq(intelligenceAlerts.status, "open")));
  const [notif] = await tx
    .select({ n: sql<number>`count(*)::int` })
    .from(notifications)
    .where(and(eq(notifications.ownerId, ownerId), isNull(notifications.readAt), or(isNull(notifications.snoozedUntil), lte(notifications.snoozedUntil, now))));
  const [todayCount] = await tx
    .select({ n: sql<number>`count(*)::int` })
    .from(tasks)
    .where(
      and(
        eq(tasks.ownerId, ownerId),
        isNull(tasks.deletedAt),
        sql`${tasks.status} not in ('completed','cancelled')`,
        or(lte(tasks.dueDate, today), eq(tasks.plannedFor, today)),
      ),
    );
  return { inbox: inbox?.n ?? 0, alerts: alerts?.n ?? 0, notifications: notif?.n ?? 0, today: todayCount?.n ?? 0 };
}
