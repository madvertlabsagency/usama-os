import { and, asc, eq, gte, inArray, isNull, lte, notInArray, or, sql } from "drizzle-orm";
import type { Tx } from "@/db/client";
import { businesses, dailyPlans, focusDeferrals, tasks, timeEntries, weeklyPlans, weeklyTargets } from "@/db/schema";
import { addDays, diffDays, startOfWeek, type ISODate } from "@/lib/dates";
import { priorityLabel } from "@/lib/constants";
import type { PortfolioEntry } from "./portfolio";
import { logActivity } from "./activity";

export async function getWeekPlan(tx: Tx, ownerId: string, weekStart: ISODate) {
  const [p] = await tx
    .select()
    .from(weeklyPlans)
    .where(and(eq(weeklyPlans.ownerId, ownerId), eq(weeklyPlans.weekStart, weekStart)))
    .limit(1);
  return p ?? null;
}

export async function upsertWeekPlan(
  tx: Tx,
  ownerId: string,
  weekStart: ISODate,
  patch: Partial<Pick<typeof weeklyPlans.$inferInsert, "topOutcomes" | "focusBusinessIds" | "availableHours" | "learningHours" | "notes" | "status" | "aiRationale">>,
) {
  const values = { ...patch, ...(patch.status === "approved" ? { approvedAt: new Date() } : {}) };
  const [row] = await tx
    .insert(weeklyPlans)
    .values({ ownerId, weekStart, ...values })
    .onConflictDoUpdate({ target: [weeklyPlans.ownerId, weeklyPlans.weekStart], set: values })
    .returning();
  return row;
}

export async function listWeekTargets(tx: Tx, ownerId: string, weekStart: ISODate) {
  return tx
    .select({ target: weeklyTargets, businessName: businesses.name, businessColor: businesses.accentColor })
    .from(weeklyTargets)
    .leftJoin(businesses, eq(businesses.id, weeklyTargets.businessId))
    .where(and(eq(weeklyTargets.ownerId, ownerId), eq(weeklyTargets.weekStart, weekStart)))
    .orderBy(asc(businesses.sortOrder), asc(weeklyTargets.createdAt));
}

export async function weekTasks(tx: Tx, ownerId: string, weekStart: ISODate) {
  const weekEnd = addDays(weekStart, 6);
  return tx
    .select({
      task: tasks,
      businessName: businesses.name,
      businessColor: businesses.accentColor,
      businessSlug: businesses.slug,
    })
    .from(tasks)
    .leftJoin(businesses, eq(businesses.id, tasks.businessId))
    .where(
      and(
        eq(tasks.ownerId, ownerId),
        isNull(tasks.deletedAt),
        isNull(tasks.parentTaskId),
        or(and(gte(tasks.plannedFor, weekStart), lte(tasks.plannedFor, weekEnd)), and(gte(tasks.dueDate, weekStart), lte(tasks.dueDate, weekEnd))),
      ),
    )
    .orderBy(asc(tasks.priority), asc(tasks.sortOrder));
}

export async function weekMinutesByBusiness(tx: Tx, ownerId: string, weekStart: ISODate) {
  const rows = await tx
    .select({ businessId: timeEntries.businessId, minutes: sql<number>`coalesce(sum(${timeEntries.minutes}),0)::int` })
    .from(timeEntries)
    .where(and(eq(timeEntries.ownerId, ownerId), gte(timeEntries.date, weekStart), lte(timeEntries.date, addDays(weekStart, 6))))
    .groupBy(timeEntries.businessId);
  return new Map(rows.map((r) => [r.businessId ?? "none", r.minutes]));
}

export type CapacityCheck = { plannedMinutes: number; availableMinutes: number | null; overBy: number; message: string };

export function capacityCheck(plannedMinutes: number, availableHours: number | null | undefined): CapacityCheck {
  if (!availableHours) {
    return { plannedMinutes, availableMinutes: null, overBy: 0, message: "Set your available hours to check capacity." };
  }
  const availableMinutes = Math.round(availableHours * 60);
  const overBy = Math.max(0, plannedMinutes - availableMinutes);
  const h = (m: number) => `${Math.round((m / 60) * 10) / 10}h`;
  return {
    plannedMinutes,
    availableMinutes,
    overBy,
    message: overBy
      ? `Planned work (${h(plannedMinutes)}) exceeds available time (${h(availableMinutes)}) by ${h(overBy)}. Defer or delegate something.`
      : `Planned ${h(plannedMinutes)} of ${h(availableMinutes)} available.`,
  };
}

export type FocusRecommendation = { businessId: string; name: string; score: number; reasons: string[] };

/** Explainable focus ranking — strategic priority first, then neglect, deadlines and commitments. */
export function recommendFocus(entries: PortfolioEntry[], today: ISODate): FocusRecommendation[] {
  const out: FocusRecommendation[] = [];
  for (const e of entries) {
    const b = e.business;
    if (e.inactivity.state === "exempt" || e.section === "future") continue;
    const reasons: string[] = [];
    let score = 0;
    const pw: Record<string, number> = { p0: 40, p1: 25, p2: 10, p3: 3 };
    score += b.priority ? (pw[b.priority] ?? 0) : 8;
    reasons.push(b.priority ? `${priorityLabel(b.priority)} priority${b.priorityConfirmed ? "" : " (not yet confirmed)"}` : "Priority not set yet — confirm it");
    if (e.inactivity.state === "due") {
      score += 15;
      reasons.push(`No meaningful progress for ${e.inactivity.inactiveDays} days`);
    }
    if (e.signals.dueThisWeek) {
      score += Math.min(20, e.signals.dueThisWeek * 5);
      reasons.push(`${e.signals.dueThisWeek} deadline${e.signals.dueThisWeek === 1 ? "" : "s"} this week`);
    }
    if (e.signals.overdue) {
      score += Math.min(15, e.signals.overdue * 5);
      reasons.push(`${e.signals.overdue} overdue`);
    }
    const ms = e.signals.nextMilestone;
    if (ms?.dueDate && diffDays(ms.dueDate, today) <= 14) {
      score += 10;
      reasons.push(`Milestone "${ms.title}" due ${ms.dueDate}`);
    }
    if ((b.relationship === "consultancy" || b.relationship === "client") && e.signals.openTasks > 0) {
      score += 5;
      reasons.push("Client commitment with open deliverables");
    }
    if (e.assessment.health === "blocked") {
      score -= 10;
      reasons.push("Blocked — focus on unblocking rather than execution");
    }
    out.push({ businessId: b.id, name: b.name, score, reasons });
  }
  return out.sort((a, b) => b.score - a.score);
}

export async function carryForward(tx: Tx, ownerId: string, fromWeek: ISODate, taskIds: string[], targetIds: string[]) {
  const toWeek = addDays(fromWeek, 7);
  let moved = 0;
  if (taskIds.length) {
    const rows = await tx
      .select()
      .from(tasks)
      .where(and(eq(tasks.ownerId, ownerId), inArray(tasks.id, taskIds), notInArray(tasks.status, ["completed", "cancelled"])));
    for (const t of rows) {
      const patch: Partial<typeof tasks.$inferInsert> = {};
      if (t.plannedFor && t.plannedFor < toWeek) patch.plannedFor = addDays(t.plannedFor, 7);
      if (t.dueDate && t.dueDate < toWeek) {
        patch.dueDate = addDays(t.dueDate, 7);
        patch.postponeCount = t.postponeCount + 1;
      }
      if (!t.plannedFor && !t.dueDate) patch.plannedFor = toWeek;
      await tx.update(tasks).set(patch).where(eq(tasks.id, t.id));
      await logActivity(tx, ownerId, {
        businessId: t.businessId,
        entityType: "task",
        entityId: t.id,
        action: "task.postponed",
        summary: `Carried forward to next week: ${t.title}`,
      });
      moved++;
    }
  }
  if (targetIds.length) {
    const rows = await tx.select().from(weeklyTargets).where(and(eq(weeklyTargets.ownerId, ownerId), inArray(weeklyTargets.id, targetIds)));
    for (const t of rows) {
      await tx.update(weeklyTargets).set({ status: "carried_over" }).where(eq(weeklyTargets.id, t.id));
      await tx.insert(weeklyTargets).values({
        ownerId,
        businessId: t.businessId,
        weekStart: toWeek,
        title: t.title,
        kind: t.kind,
        targetValue: t.targetValue,
        currentValue: t.currentValue,
        unit: t.unit,
        estimatedHours: t.estimatedHours,
        notes: t.notes,
        carriedFromId: t.id,
        status: "planned",
      });
      moved++;
    }
  }
  return moved;
}

export async function listDeferrals(tx: Tx, ownerId: string, scope: "week" | "not_now", weekStart?: ISODate) {
  const conds = [eq(focusDeferrals.ownerId, ownerId), eq(focusDeferrals.scope, scope), eq(focusDeferrals.status, "parked")];
  if (scope === "week" && weekStart) conds.push(eq(focusDeferrals.weekStart, weekStart));
  return tx
    .select({ deferral: focusDeferrals, businessName: businesses.name, businessColor: businesses.accentColor })
    .from(focusDeferrals)
    .leftJoin(businesses, eq(businesses.id, focusDeferrals.businessId))
    .where(and(...conds))
    .orderBy(asc(focusDeferrals.createdAt));
}

export async function getDailyPlan(tx: Tx, ownerId: string, date: ISODate) {
  const [p] = await tx.select().from(dailyPlans).where(and(eq(dailyPlans.ownerId, ownerId), eq(dailyPlans.date, date))).limit(1);
  return p ?? null;
}

export async function upsertDailyPlan(tx: Tx, ownerId: string, date: ISODate, patch: Partial<typeof dailyPlans.$inferInsert>) {
  const [row] = await tx
    .insert(dailyPlans)
    .values({ ownerId, date, ...patch })
    .onConflictDoUpdate({ target: [dailyPlans.ownerId, dailyPlans.date], set: patch })
    .returning();
  return row;
}

export type SuggestedItem = { taskId: string; title: string; businessName: string | null; minutes: number; reason: string };

/** Deterministic "suggest today's plan": overdue → due today → planned → focus-business top tasks, within capacity. */
export async function suggestTodayPlan(tx: Tx, ownerId: string, today: ISODate, availableHours: number, focusBusinessIds: string[]) {
  const rows = await tx
    .select({ task: tasks, businessName: businesses.name, businessPriority: businesses.priority, lifecycle: businesses.lifecycleStage, pausedUntil: businesses.pausedUntil })
    .from(tasks)
    .leftJoin(businesses, eq(businesses.id, tasks.businessId))
    .where(
      and(
        eq(tasks.ownerId, ownerId),
        isNull(tasks.deletedAt),
        isNull(tasks.parentTaskId),
        inArray(tasks.status, ["inbox", "backlog", "planned", "in_progress", "in_review"]),
      ),
    );
  const eligible = rows.filter(
    (r) =>
      !r.businessName ||
      (r.businessPriority !== "parked" && r.businessPriority !== "someday" && !["parked", "paused", "archived"].includes(r.lifecycle ?? "") && !(r.pausedUntil && r.pausedUntil >= today)),
  );
  const ranked: (SuggestedItem & { rank: number })[] = [];
  for (const r of eligible) {
    const t = r.task;
    let rank = 99;
    let reason = "";
    if (t.dueDate && t.dueDate < today) {
      rank = 0;
      reason = `Overdue since ${t.dueDate}`;
    } else if (t.dueDate === today) {
      rank = 1;
      reason = "Due today";
    } else if (t.plannedFor === today) {
      rank = 2;
      reason = "Planned for today";
    } else if (t.status === "in_progress") {
      rank = 3;
      reason = "Already in progress";
    } else if (t.businessId && focusBusinessIds.includes(t.businessId) && (t.priority === "p0" || t.priority === "p1")) {
      rank = 4;
      reason = "High priority in a focus business this week";
    } else if (t.priority === "p0") {
      rank = 5;
      reason = "Critical priority";
    }
    if (rank < 99) {
      ranked.push({ taskId: t.id, title: t.title, businessName: r.businessName, minutes: t.estimateMinutes ?? 45, reason, rank: rank * 10 + Number(t.priority.slice(1) || 4) });
    }
  }
  ranked.sort((a, b) => a.rank - b.rank);
  const capacity = Math.round(availableHours * 60);
  const picked: SuggestedItem[] = [];
  let used = 0;
  for (const item of ranked) {
    if (used + item.minutes > capacity && picked.length > 0 && item.rank >= 20) continue;
    picked.push({ taskId: item.taskId, title: item.title, businessName: item.businessName, minutes: item.minutes, reason: item.reason });
    used += item.minutes;
    if (picked.length >= 12) break;
  }
  return { items: picked, minutes: used, capacity };
}

export { startOfWeek };
