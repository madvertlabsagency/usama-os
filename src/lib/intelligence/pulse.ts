/** Business Pulse — explainable health assessment, momentum and section assignment. */
import type { InactivityResult } from "./inactivity";

export type HealthAssessment = { health: "on_track" | "needs_attention" | "at_risk" | "blocked" | "no_recent_update"; reasons: string[] };

export type AssessInput = {
  manualHealth: string;
  lifecycleStage: string;
  statusUpdatedAt: Date | null;
  staleDays: number;
  daysSinceStatus: number | null;
  inactivity: InactivityResult;
  overdueCount: number;
  overdueMilestones: number;
  blockers: string | null;
};

export function assessHealth(i: AssessInput): HealthAssessment {
  if (i.inactivity.state === "exempt") {
    return { health: (i.manualHealth as HealthAssessment["health"]) ?? "no_recent_update", reasons: [`Not assessed: ${i.inactivity.reason}.`] };
  }
  const reasons: string[] = [];
  if (i.manualHealth === "blocked" || (i.blockers && i.blockers.trim())) {
    reasons.push(i.blockers?.trim() ? `Blocker recorded: ${i.blockers.trim()}` : "You marked this business as blocked.");
    return { health: "blocked", reasons };
  }
  const inact = i.inactivity;
  const risk: string[] = [];
  if (i.overdueMilestones > 0) risk.push(`${i.overdueMilestones} milestone${i.overdueMilestones === 1 ? " is" : "s are"} past due.`);
  if (i.overdueCount >= 3) risk.push(`${i.overdueCount} tasks are overdue.`);
  if (inact.state === "due" && inact.inactiveDays >= inact.thresholdDays * 2) {
    risk.push(`No meaningful progress for ${inact.inactiveDays} days — twice the ${inact.thresholdDays}-day review threshold.`);
  }
  if (risk.length) return { health: "at_risk", reasons: risk };

  const attention: string[] = [];
  if (inact.state === "due") attention.push(`No meaningful progress for ${inact.inactiveDays} days (review threshold ${inact.thresholdDays} days).`);
  if (i.overdueCount > 0) attention.push(`${i.overdueCount} task${i.overdueCount === 1 ? " is" : "s are"} overdue.`);
  if (i.daysSinceStatus != null && i.daysSinceStatus > i.staleDays) {
    attention.push(`Status report last updated ${i.daysSinceStatus} days ago (stale after ${i.staleDays}).`);
  }
  if (attention.length) return { health: "needs_attention", reasons: attention };

  if (i.statusUpdatedAt == null) {
    return { health: "no_recent_update", reasons: ["No status update recorded yet — confirm where this business stands."] };
  }
  const ok: string[] = [];
  if (inact.state === "ok") {
    ok.push(
      inact.inactiveDays === 0
        ? "Meaningful progress today."
        : `Last meaningful progress ${inact.inactiveDays} day${inact.inactiveDays === 1 ? "" : "s"} ago (within the ${inact.thresholdDays}-day threshold).`,
    );
  }
  ok.push("No overdue tasks or milestones.");
  return { health: "on_track", reasons: ok };
}

export type Momentum = { trend: "up" | "flat" | "down" | "none"; thisWeek: number; lastWeek: number; explanation: string };

export function momentumTrend(thisWeek: number, lastWeek: number): Momentum {
  if (thisWeek === 0 && lastWeek === 0) return { trend: "none", thisWeek, lastWeek, explanation: "No meaningful activity in the last 14 days." };
  const trend = thisWeek > lastWeek ? "up" : thisWeek < lastWeek ? "down" : "flat";
  return {
    trend,
    thisWeek,
    lastWeek,
    explanation: `${thisWeek} meaningful action${thisWeek === 1 ? "" : "s"} in the last 7 days vs ${lastWeek} in the 7 days before.`,
  };
}

export type PulseSection = "attention" | "on_track" | "losing_momentum" | "blocked" | "waiting" | "paused" | "future";

export const PULSE_SECTIONS: { key: PulseSection; title: string; description: string }[] = [
  { key: "attention", title: "Needs immediate attention", description: "At risk, or a high-priority business past its review threshold." },
  { key: "blocked", title: "Blocked", description: "A blocker is recorded. Resolve, delegate, or pause intentionally." },
  { key: "waiting", title: "Waiting for others", description: "Most open work depends on someone else." },
  { key: "losing_momentum", title: "Losing momentum", description: "Activity is slowing or close to the review threshold." },
  { key: "on_track", title: "On track", description: "Progress is within the expected rhythm." },
  { key: "paused", title: "Intentionally paused", description: "Planned breaks — no alerts." },
  { key: "future", title: "Future ventures", description: "Parked or early-stage ideas." },
];

export function pulseSection(args: {
  lifecycleStage: string;
  relationship: string;
  priority: string | null;
  inactivity: InactivityResult;
  assessment: HealthAssessment;
  momentum: Momentum;
  openTaskCount: number;
  waitingCount: number;
}): PulseSection {
  const { inactivity: inact, assessment: a } = args;
  if (args.lifecycleStage === "parked" || args.relationship === "future" || args.lifecycleStage === "idea" || args.priority === "parked") return "future";
  if (inact.state === "exempt") return "paused";
  if (a.health === "blocked") return "blocked";
  if (a.health === "at_risk") return "attention";
  if (inact.state === "due" && (args.priority === "p0" || args.priority === "p1")) return "attention";
  if (args.openTaskCount > 0 && args.waitingCount / args.openTaskCount >= 0.5) return "waiting";
  if (inact.state === "due" || args.momentum.trend === "down" || (inact.state === "ok" && inact.daysUntilDue <= 1)) return "losing_momentum";
  if (a.health === "needs_attention") return "losing_momentum";
  return "on_track";
}
