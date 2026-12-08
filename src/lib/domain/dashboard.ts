import { and, asc, desc, eq, gte, isNull, lte, sql } from "drizzle-orm";
import type { Tx } from "@/db/client";
import { intelligenceAlerts, learningPrograms, learningSessions, scheduledJobs, tasks, timeEntries } from "@/db/schema";
import { diffDays, startOfWeek, todayISO, zonedParts, type ISODate } from "@/lib/dates";
import { getPreferences } from "./prefs";
import { loadPortfolio, type PortfolioEntry } from "./portfolio";
import { getDailyPlan, recommendFocus, getWeekPlan } from "./planning";
import { listTasks } from "./tasks";
import { runIntelligenceScan } from "./scan";

/** Run the neglect scan opportunistically when the scheduled run is older than `maxAgeHours`. */
export async function maybeRunScan(tx: Tx, ownerId: string, tz: string, now = new Date(), maxAgeHours = 4) {
  const [job] = await tx
    .select()
    .from(scheduledJobs)
    .where(and(eq(scheduledJobs.ownerId, ownerId), eq(scheduledJobs.kind, "intelligence_scan")))
    .limit(1);
  if (job && !job.enabled) return null;
  if (job?.lastRunAt && now.getTime() - job.lastRunAt.getTime() < maxAgeHours * 3600_000) return null;
  const summary = await runIntelligenceScan(tx, ownerId, tz, now);
  if (job) await tx.update(scheduledJobs).set({ lastRunAt: now }).where(eq(scheduledJobs.id, job.id));
  return summary;
}

export type WhySpotlight = { entry: PortfolioEntry; reason: "neglected" | "daily" } | null;

/** Pick whose WHY to show today: a neglected venture first, otherwise rotate daily. */
export function pickWhySpotlight(portfolio: PortfolioEntry[], today: ISODate): WhySpotlight {
  const withWhy = portfolio.filter((e) => e.signals.primaryWhy && e.section !== "future" && e.inactivity.state !== "exempt");
  const neglected = withWhy.filter((e) => e.inactivity.state === "due");
  if (neglected.length) {
    neglected.sort((a, b) => (b.inactivity.state === "due" ? b.inactivity.inactiveDays : 0) - (a.inactivity.state === "due" ? a.inactivity.inactiveDays : 0));
    return { entry: neglected[0], reason: "neglected" };
  }
  if (!withWhy.length) return null;
  const dayIndex = Math.abs(diffDays(today, "2026-01-01"));
  return { entry: withWhy[dayIndex % withWhy.length], reason: "daily" };
}

export async function loadDashboard(tx: Tx, user: { id: string; timezone: string; name: string }, now = new Date()) {
  const tz = user.timezone;
  const today = todayISO(tz, now);
  const weekStart = startOfWeek(today, 1);
  await maybeRunScan(tx, user.id, tz, now);
  const prefs = await getPreferences(tx, user.id);
  const portfolio = await loadPortfolio(tx, user.id, tz, now);
  const focus = recommendFocus(portfolio, today).slice(0, 3);
  const [dailyPlan, weekPlan] = await Promise.all([getDailyPlan(tx, user.id, today), getWeekPlan(tx, user.id, weekStart)]);
  const todayTasks = await listTasks(tx, user.id, { view: "today" }, today);
  const alerts = await tx
    .select()
    .from(intelligenceAlerts)
    .where(and(eq(intelligenceAlerts.ownerId, user.id), eq(intelligenceAlerts.status, "open")))
    .orderBy(sql`case ${intelligenceAlerts.severity} when 'critical' then 0 when 'attention' then 1 else 2 end`, desc(intelligenceAlerts.createdAt))
    .limit(4);

  const [week] = await tx
    .select({
      completed: sql<number>`count(*) filter (where ${tasks.completedAt} >= ${weekStart}::date)::int`,
      overdue: sql<number>`count(*) filter (where ${tasks.dueDate} < ${today}::date and ${tasks.status} not in ('completed','cancelled'))::int`,
    })
    .from(tasks)
    .where(and(eq(tasks.ownerId, user.id), isNull(tasks.deletedAt)));
  const [mins] = await tx
    .select({ minutes: sql<number>`coalesce(sum(${timeEntries.minutes}),0)::int` })
    .from(timeEntries)
    .where(and(eq(timeEntries.ownerId, user.id), gte(timeEntries.date, weekStart), lte(timeEntries.date, today)));

  const [program] = await tx
    .select()
    .from(learningPrograms)
    .where(and(eq(learningPrograms.ownerId, user.id), eq(learningPrograms.status, "active")))
    .orderBy(asc(learningPrograms.startDate))
    .limit(1);
  let mission: { name: string; started: boolean; dayNumber: number; totalDays: number; loggedHours: number; targetHours: number | null } | null = null;
  if (program?.startDate && program.endDate) {
    const [l] = await tx
      .select({ minutes: sql<number>`coalesce(sum(${learningSessions.minutes}),0)::int` })
      .from(learningSessions)
      .where(and(eq(learningSessions.ownerId, user.id), gte(learningSessions.date, program.startDate), lte(learningSessions.date, program.endDate)));
    const totalDays = diffDays(program.endDate, program.startDate) + 1;
    const dayNumber = Math.min(totalDays, Math.max(0, diffDays(today, program.startDate) + 1));
    mission = {
      name: program.name,
      started: today >= program.startDate,
      dayNumber,
      totalDays,
      loggedHours: Math.round(((l?.minutes ?? 0) / 60) * 10) / 10,
      targetHours: program.targetHours ?? null,
    };
  }

  return {
    today,
    hour: zonedParts(now, tz).hour,
    prefs,
    portfolio,
    focus,
    dailyPlan,
    weekPlan,
    todayTasks,
    alerts,
    week: { completed: week?.completed ?? 0, overdue: week?.overdue ?? 0, minutes: mins?.minutes ?? 0 },
    mission,
    spotlight: pickWhySpotlight(portfolio, today),
  };
}
