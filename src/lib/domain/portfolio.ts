/**
 * Portfolio assembly: businesses + execution signals + deterministic intelligence.
 * One function feeds the Executive Dashboard, Business Pulse, alerts and AI context.
 */
import { and, asc, eq, isNull } from "drizzle-orm";
import type { Tx } from "@/db/client";
import { businesses, type Business } from "@/db/schema";
import { diffDays, todayISO } from "@/lib/dates";
import { evaluateInactivity, type InactivityResult } from "@/lib/intelligence/inactivity";
import { assessHealth, momentumTrend, pulseSection, type HealthAssessment, type Momentum, type PulseSection } from "@/lib/intelligence/pulse";
import { getPreferences } from "./prefs";
import { emptySignals, loadSignals, type BusinessSignals } from "./signals";

export type PortfolioEntry = {
  business: Business;
  signals: BusinessSignals;
  inactivity: InactivityResult;
  assessment: HealthAssessment;
  momentum: Momentum;
  section: PulseSection;
  daysSinceStatus: number | null;
  statusStale: boolean;
  progress: { value: number; label: string } | null;
};

export async function listActiveBusinesses(tx: Tx, ownerId: string, opts: { includeArchived?: boolean } = {}) {
  const where = opts.includeArchived
    ? and(eq(businesses.ownerId, ownerId), isNull(businesses.deletedAt))
    : and(eq(businesses.ownerId, ownerId), isNull(businesses.deletedAt), isNull(businesses.archivedAt));
  return tx.select().from(businesses).where(where).orderBy(asc(businesses.sortOrder), asc(businesses.createdAt));
}

export async function loadPortfolio(tx: Tx, ownerId: string, tz: string, now = new Date()): Promise<PortfolioEntry[]> {
  const today = todayISO(tz, now);
  const [prefs, list, signals] = await Promise.all([
    getPreferences(tx, ownerId),
    listActiveBusinesses(tx, ownerId),
    loadSignals(tx, ownerId, today, now),
  ]);
  return list.map((b) => {
    const s = signals.get(b.id) ?? emptySignals();
    const inactivity = evaluateInactivity({
      business: b,
      thresholds: prefs.inactivityThresholds,
      signals: {
        lastMeaningfulAt: s.lastMeaningfulAt,
        lastMeaningfulSummary: s.lastMeaningfulSummary,
        overdueCount: s.overdue,
        openTaskCount: s.openTasks,
        waitingCount: s.waiting,
        blockedTaskCount: s.blockedTasks,
        firstWaitingTitle: s.firstWaitingTitle,
      },
      primaryWhy: s.primaryWhy,
      nextMilestone: s.nextMilestone,
      suggestedTask: s.topTask,
      now,
      tz,
    });
    const daysSinceStatus = b.statusUpdatedAt ? diffDays(today, todayISO(tz, b.statusUpdatedAt)) : null;
    const assessment = assessHealth({
      manualHealth: b.health,
      lifecycleStage: b.lifecycleStage,
      statusUpdatedAt: b.statusUpdatedAt,
      staleDays: prefs.staleUpdateDays,
      daysSinceStatus,
      inactivity,
      overdueCount: s.overdue,
      overdueMilestones: s.overdueMilestones,
      blockers: b.blockers,
    });
    const momentum = momentumTrend(s.meaningfulThisWeek, s.meaningfulLastWeek);
    const section = pulseSection({
      lifecycleStage: b.lifecycleStage,
      relationship: b.relationship,
      priority: b.priority,
      inactivity,
      assessment,
      momentum,
      openTaskCount: s.openTasks,
      waitingCount: s.waiting,
    });
    const progress = s.milestonesTotal
      ? { value: Math.round((s.milestonesAchieved / s.milestonesTotal) * 100), label: `${s.milestonesAchieved} of ${s.milestonesTotal} milestones achieved` }
      : null;
    return {
      business: b,
      signals: s,
      inactivity,
      assessment,
      momentum,
      section,
      daysSinceStatus,
      statusStale: daysSinceStatus == null || daysSinceStatus > prefs.staleUpdateDays,
      progress,
    };
  });
}
