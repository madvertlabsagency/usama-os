import { and, desc, eq, isNull, lte, or, sql } from "drizzle-orm";
import type { Tx } from "@/db/client";
import { notificationDeliveries, notifications } from "@/db/schema";
import { getPreferences } from "./prefs";

export type NotifyInput = {
  kind: string;
  title: string;
  body?: string | null;
  link?: string | null;
  businessId?: string | null;
  taskId?: string | null;
  alertId?: string | null;
  dedupeKey: string;
  priority?: "low" | "normal" | "high";
};

/** Create an in-app notification once per dedupe key. Returns null when deduplicated or muted. */
export async function notify(tx: Tx, ownerId: string, input: NotifyInput) {
  const prefs = await getPreferences(tx, ownerId);
  if (!prefs.inAppNotifications) return null;
  if (prefs.notificationKinds?.[input.kind] === false) return null;
  const [row] = await tx
    .insert(notifications)
    .values({
      ownerId,
      kind: input.kind,
      title: input.title,
      body: input.body ?? null,
      link: input.link ?? null,
      businessId: input.businessId ?? null,
      taskId: input.taskId ?? null,
      alertId: input.alertId ?? null,
      dedupeKey: input.dedupeKey,
      priority: input.priority ?? "normal",
    })
    .onConflictDoNothing({ target: [notifications.ownerId, notifications.dedupeKey] })
    .returning();
  if (row) {
    await tx.insert(notificationDeliveries).values({ ownerId, notificationId: row.id, channel: "in_app", status: "sent" });
  }
  return row ?? null;
}

export async function unreadCount(tx: Tx, ownerId: string, now = new Date()) {
  const [r] = await tx
    .select({ n: sql<number>`count(*)::int` })
    .from(notifications)
    .where(and(eq(notifications.ownerId, ownerId), isNull(notifications.readAt), or(isNull(notifications.snoozedUntil), lte(notifications.snoozedUntil, now))));
  return r?.n ?? 0;
}

export async function listNotifications(tx: Tx, ownerId: string, opts: { unreadOnly?: boolean; limit?: number } = {}) {
  const now = new Date();
  const conds = [eq(notifications.ownerId, ownerId), or(isNull(notifications.snoozedUntil), lte(notifications.snoozedUntil, now))];
  if (opts.unreadOnly) conds.push(isNull(notifications.readAt));
  return tx
    .select()
    .from(notifications)
    .where(and(...conds))
    .orderBy(desc(notifications.createdAt))
    .limit(opts.limit ?? 100);
}
