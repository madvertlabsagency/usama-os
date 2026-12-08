/**
 * Intelligence scan — runs server-side (cron, or opportunistically on dashboard load).
 * Creates/resolves neglect alerts and actionable, deduplicated notifications.
 */
import { and, eq, inArray, isNull, lte, notInArray, sql } from "drizzle-orm";
import type { Tx } from "@/db/client";
import { delegations, financialTransactions, intelligenceAlerts, milestones, reminders, tasks, teamMembers } from "@/db/schema";
import { addDays, startOfWeek, todayISO } from "@/lib/dates";
import { loadPortfolio } from "./portfolio";
import { notify } from "./notifications";

export type ScanSummary = { alertsCreated: number; alertsResolved: number; notifications: number };

export async function runIntelligenceScan(tx: Tx, ownerId: string, tz: string, now = new Date()): Promise<ScanSummary> {
  const today = todayISO(tz, now);
  const weekStart = startOfWeek(today, 1);
  const portfolio = await loadPortfolio(tx, ownerId, tz, now);
  const summary: ScanSummary = { alertsCreated: 0, alertsResolved: 0, notifications: 0 };
  const dueKeys = new Set<string>();

  for (const e of portfolio) {
    const b = e.business;
    if (e.inactivity.state === "due") {
      const a = e.inactivity.alert;
      dueKeys.add(a.dedupeKey);
      const [existing] = await tx
        .select()
        .from(intelligenceAlerts)
        .where(and(eq(intelligenceAlerts.ownerId, ownerId), eq(intelligenceAlerts.dedupeKey, a.dedupeKey)))
        .limit(1);
      if (!existing) {
        const [created] = await tx
          .insert(intelligenceAlerts)
          .values({ ownerId, businessId: b.id, kind: a.kind, dedupeKey: a.dedupeKey, severity: a.severity, title: a.title, body: a.body, context: a.context })
          .returning();
        summary.alertsCreated++;
        const n = await notify(tx, ownerId, {
          kind: a.kind,
          title: a.title,
          body: a.body.split("\n")[0],
          link: `/alerts#${created.id}`,
          businessId: b.id,
          alertId: created.id,
          dedupeKey: `alert:${a.dedupeKey}`,
          priority: a.severity === "critical" ? "high" : "normal",
        });
        if (n) summary.notifications++;
      } else if (existing.status === "open") {
        // Refresh text (days count grows) without creating a duplicate.
        await tx
          .update(intelligenceAlerts)
          .set({ body: a.body, context: a.context, severity: a.severity, lastEvaluatedAt: now })
          .where(eq(intelligenceAlerts.id, existing.id));
      } else if (existing.status === "snoozed" && existing.snoozedUntil && existing.snoozedUntil <= now) {
        await tx
          .update(intelligenceAlerts)
          .set({ status: "open", body: a.body, context: a.context, lastEvaluatedAt: now })
          .where(eq(intelligenceAlerts.id, existing.id));
      }
    }

    // Stale status reminder — at most once per business per week.
    if (e.inactivity.state !== "exempt" && e.statusStale) {
      const n = await notify(tx, ownerId, {
        kind: "stale_status",
        title: `Update the status of ${b.name}`,
        body: e.daysSinceStatus == null ? "No status report recorded yet." : `Last status update was ${e.daysSinceStatus} days ago.`,
        link: `/b/${b.slug}/status`,
        businessId: b.id,
        dedupeKey: `stale_status:${b.id}:${weekStart}`,
        priority: "low",
      });
      if (n) summary.notifications++;
    }
  }

  // Resolve alerts whose episode ended (new meaningful activity, pause, priority change…).
  const open = await tx
    .select({ id: intelligenceAlerts.id, key: intelligenceAlerts.dedupeKey })
    .from(intelligenceAlerts)
    .where(and(eq(intelligenceAlerts.ownerId, ownerId), inArray(intelligenceAlerts.status, ["open", "snoozed"]), inArray(intelligenceAlerts.kind, ["inactivity", "blocker_check"])));
  const toResolve = open.filter((a) => !dueKeys.has(a.key)).map((a) => a.id);
  if (toResolve.length) {
    await tx.update(intelligenceAlerts).set({ status: "resolved", resolvedAt: now }).where(inArray(intelligenceAlerts.id, toResolve));
    summary.alertsResolved = toResolve.length;
  }

  // Overdue and due-today digests (one per day).
  const [{ overdue, dueToday }] = await tx
    .select({
      overdue: sql<number>`count(*) filter (where ${tasks.dueDate} < ${today}::date)::int`,
      dueToday: sql<number>`count(*) filter (where ${tasks.dueDate} = ${today}::date)::int`,
    })
    .from(tasks)
    .where(and(eq(tasks.ownerId, ownerId), isNull(tasks.deletedAt), notInArray(tasks.status, ["completed", "cancelled"])));
  if (overdue > 0 && (await notify(tx, ownerId, { kind: "overdue", title: `${overdue} overdue task${overdue === 1 ? "" : "s"}`, body: "Reschedule, delegate or complete them.", link: "/tasks?view=overdue", dedupeKey: `overdue:${today}` }))) summary.notifications++;
  if (dueToday > 0 && (await notify(tx, ownerId, { kind: "deadline", title: `${dueToday} task${dueToday === 1 ? "" : "s"} due today`, link: "/today", dedupeKey: `due_today:${today}` }))) summary.notifications++;

  // Milestones due within 3 days.
  const soon = await tx
    .select({ id: milestones.id, title: milestones.title, dueDate: milestones.dueDate, businessId: milestones.businessId })
    .from(milestones)
    .where(and(eq(milestones.ownerId, ownerId), isNull(milestones.deletedAt), inArray(milestones.status, ["planned", "in_progress"]), lte(milestones.dueDate, addDays(today, 3))));
  for (const m of soon) {
    if (await notify(tx, ownerId, { kind: "milestone", title: `Milestone due ${m.dueDate! < today ? "(past due)" : "soon"}: ${m.title}`, link: "/milestones", businessId: m.businessId, dedupeKey: `milestone:${m.id}:${m.dueDate}`, priority: "high" })) summary.notifications++;
  }

  // Delegation follow-ups.
  const followups = await tx
    .select({ id: delegations.id, followUpDate: delegations.followUpDate, taskTitle: tasks.title, person: teamMembers.name, businessId: delegations.businessId, taskId: delegations.taskId })
    .from(delegations)
    .innerJoin(tasks, eq(tasks.id, delegations.taskId))
    .innerJoin(teamMembers, eq(teamMembers.id, delegations.teamMemberId))
    .where(and(eq(delegations.ownerId, ownerId), eq(delegations.status, "active"), lte(delegations.followUpDate, today)));
  for (const f of followups) {
    if (await notify(tx, ownerId, { kind: "delegation", title: `Follow up with ${f.person}: ${f.taskTitle}`, link: "/team?tab=waiting", businessId: f.businessId, taskId: f.taskId, dedupeKey: `followup:${f.id}:${f.followUpDate}` })) summary.notifications++;
  }

  // Upcoming payments (pending transactions due within 3 days).
  const payments = await tx
    .select({ id: financialTransactions.id, description: financialTransactions.description, dueDate: financialTransactions.dueDate, kind: financialTransactions.kind, amount: financialTransactions.amount, currency: financialTransactions.currency })
    .from(financialTransactions)
    .where(and(eq(financialTransactions.ownerId, ownerId), isNull(financialTransactions.deletedAt), eq(financialTransactions.status, "pending"), lte(financialTransactions.dueDate, addDays(today, 3))));
  for (const p of payments) {
    const label = p.kind === "income" ? "Payment to collect" : "Payment due";
    if (await notify(tx, ownerId, { kind: "payment", title: `${label}: ${p.description} (${p.currency} ${p.amount})`, link: "/finance?tab=outstanding", dedupeKey: `payment:${p.id}:${p.dueDate}` })) summary.notifications++;
  }

  // Due reminders.
  const due = await tx.select().from(reminders).where(and(eq(reminders.ownerId, ownerId), eq(reminders.status, "pending"), lte(reminders.remindAt, now)));
  for (const r of due) {
    await notify(tx, ownerId, { kind: "reminder", title: r.title, body: r.notes, link: r.taskId ? `/tasks?task=${r.taskId}` : "/notifications", businessId: r.businessId, taskId: r.taskId, dedupeKey: `reminder:${r.id}`, priority: "high" });
    await tx.update(reminders).set({ status: "sent", sentAt: now }).where(eq(reminders.id, r.id));
    summary.notifications++;
  }

  return summary;
}
