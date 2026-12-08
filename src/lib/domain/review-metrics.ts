import { and, eq, gte, isNull, lte, sql } from "drizzle-orm";
import type { Tx } from "@/db/client";
import { activityEvents, decisions, tasks, timeEntries, weeklyTargets } from "@/db/schema";
import { addDays, zonedToInstant, type ISODate } from "@/lib/dates";

export type PeriodMetrics = {
  from: ISODate;
  to: ISODate;
  tasksCompleted: number;
  meaningfulActions: number;
  minutesLogged: number;
  decisions: number;
  targets: { total: number; achieved: number; missed: number };
  byBusiness: Record<string, { completed: number; meaningful: number; minutes: number }>;
};

/** Facts for a review period, computed from records only. */
export async function periodMetrics(tx: Tx, ownerId: string, from: ISODate, to: ISODate, tz: string): Promise<PeriodMetrics> {
  const start = zonedToInstant(from, "00:00", tz);
  const end = zonedToInstant(addDays(to, 1), "00:00", tz);
  const [done, acts, mins, decs, tgts] = await Promise.all([
    tx
      .select({ businessId: tasks.businessId, n: sql<number>`count(*)::int` })
      .from(tasks)
      .where(and(eq(tasks.ownerId, ownerId), isNull(tasks.deletedAt), eq(tasks.status, "completed"), gte(tasks.completedAt, start), lte(tasks.completedAt, end)))
      .groupBy(tasks.businessId),
    tx
      .select({ businessId: activityEvents.businessId, n: sql<number>`count(*)::int` })
      .from(activityEvents)
      .where(and(eq(activityEvents.ownerId, ownerId), eq(activityEvents.isMeaningful, true), gte(activityEvents.createdAt, start), lte(activityEvents.createdAt, end)))
      .groupBy(activityEvents.businessId),
    tx
      .select({ businessId: timeEntries.businessId, n: sql<number>`coalesce(sum(${timeEntries.minutes}),0)::int` })
      .from(timeEntries)
      .where(and(eq(timeEntries.ownerId, ownerId), gte(timeEntries.date, from), lte(timeEntries.date, to)))
      .groupBy(timeEntries.businessId),
    tx.select({ n: sql<number>`count(*)::int` }).from(decisions).where(and(eq(decisions.ownerId, ownerId), isNull(decisions.deletedAt), gte(decisions.createdAt, start), lte(decisions.createdAt, end))),
    tx.select({ status: weeklyTargets.status }).from(weeklyTargets).where(and(eq(weeklyTargets.ownerId, ownerId), gte(weeklyTargets.weekStart, from), lte(weeklyTargets.weekStart, to))),
  ]);
  const byBusiness: PeriodMetrics["byBusiness"] = {};
  const slot = (k: string | null) => (byBusiness[k ?? "none"] ??= { completed: 0, meaningful: 0, minutes: 0 });
  for (const r of done) slot(r.businessId).completed += r.n;
  for (const r of acts) slot(r.businessId).meaningful += r.n;
  for (const r of mins) slot(r.businessId).minutes += r.n;
  return {
    from,
    to,
    tasksCompleted: done.reduce((a, r) => a + r.n, 0),
    meaningfulActions: acts.reduce((a, r) => a + r.n, 0),
    minutesLogged: mins.reduce((a, r) => a + r.n, 0),
    decisions: decs[0]?.n ?? 0,
    targets: { total: tgts.length, achieved: tgts.filter((t) => t.status === "achieved").length, missed: tgts.filter((t) => t.status === "missed").length },
    byBusiness,
  };
}
