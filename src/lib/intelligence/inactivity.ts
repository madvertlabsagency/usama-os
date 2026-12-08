/**
 * Project Neglect Detection Engine — deterministic and explainable.
 * Pure function: given a business, its signals and the founder's thresholds, decide whether
 * it is exempt, fine, or due for a (non-judgmental) attention alert.
 */
import { diffDays, formatDate, todayISO, type ISODate } from "@/lib/dates";

export const DEFAULT_THRESHOLDS: Record<string, number | null> = { p0: 2, p1: 4, p2: 7, p3: 14, someday: null, parked: null, unset: 7 };

export type InactivityBusiness = {
  id: string;
  name: string;
  priority: string | null;
  lifecycleStage: string;
  pausedUntil: string | null;
  pauseReason?: string | null;
  archivedAt?: Date | null;
  activityThresholdDays: number | null;
  health: string;
  blockers: string | null;
  nextStep: string | null;
  strategicObjective: string | null;
  createdAt: Date;
};

export type InactivitySignals = {
  lastMeaningfulAt: Date | null;
  lastMeaningfulSummary?: string | null;
  overdueCount: number;
  openTaskCount: number;
  waitingCount: number;
  blockedTaskCount: number;
  firstWaitingTitle?: string | null;
};

export type InactivityInput = {
  business: InactivityBusiness;
  thresholds: Record<string, number | null>;
  signals: InactivitySignals;
  primaryWhy: string | null;
  nextMilestone: { title: string; dueDate: string | null } | null;
  suggestedTask: { id: string; title: string; estimateMinutes: number | null } | null;
  now: Date;
  tz: string;
};

export type AlertDraft = {
  kind: "inactivity" | "blocker_check";
  dedupeKey: string;
  severity: "info" | "attention" | "critical";
  title: string;
  body: string;
  context: {
    businessId: string;
    inactiveDays: number;
    thresholdDays: number;
    why: string | null;
    strategicGoal: string | null;
    blocker: string | null;
    atStake: string | null;
    nextAction: string;
    nextActionTaskId: string | null;
    estimateMinutes: number;
    dependencyDelay: boolean;
    referenceDate: ISODate;
  };
};

export type InactivityResult =
  | { state: "exempt"; reason: string }
  | { state: "ok"; inactiveDays: number; thresholdDays: number; daysUntilDue: number; referenceDate: ISODate }
  | { state: "due"; inactiveDays: number; thresholdDays: number; referenceDate: ISODate; alert: AlertDraft };

const PAUSED_STAGES = new Set(["paused", "parked", "archived"]);

export function thresholdFor(business: Pick<InactivityBusiness, "priority" | "activityThresholdDays">, thresholds: Record<string, number | null>) {
  if (business.activityThresholdDays && business.activityThresholdDays > 0) return business.activityThresholdDays;
  // Priority not yet confirmed → a neutral default ("unset", 7 days, editable in Settings).
  const key = business.priority ?? "unset";
  if (key in thresholds) return thresholds[key] ?? null;
  return DEFAULT_THRESHOLDS[key] ?? null;
}

export function evaluateInactivity(input: InactivityInput): InactivityResult {
  const { business: b, signals, now, tz } = input;
  const today = todayISO(tz, now);

  if (b.archivedAt) return { state: "exempt", reason: "Archived" };
  if (PAUSED_STAGES.has(b.lifecycleStage)) {
    return { state: "exempt", reason: b.lifecycleStage === "parked" ? "Intentionally parked" : `Lifecycle is ${b.lifecycleStage}` };
  }
  if (b.pausedUntil && b.pausedUntil >= today) {
    return { state: "exempt", reason: `Planned pause until ${formatDate(b.pausedUntil, { year: true })}${b.pauseReason ? ` — ${b.pauseReason}` : ""}` };
  }
  const baseThreshold = thresholdFor(b, input.thresholds);
  if (baseThreshold == null) return { state: "exempt", reason: `No inactivity alerts for priority ${b.priority ?? "not set"}` };

  const reference = signals.lastMeaningfulAt ?? b.createdAt;
  const referenceDate = todayISO(tz, reference);
  const inactiveDays = Math.max(0, diffDays(today, referenceDate));

  const hasBlocker = Boolean(b.blockers && b.blockers.trim()) || b.health === "blocked";
  const stalledOpen = signals.openTaskCount > 0 && signals.waitingCount + signals.blockedTaskCount >= signals.openTaskCount;
  const dependencyDelay = stalledOpen && signals.waitingCount > 0;
  // External blockers and dependency delays get more patience before we nudge.
  const thresholdDays = hasBlocker || dependencyDelay ? baseThreshold * 2 : baseThreshold;

  if (inactiveDays < thresholdDays) {
    return { state: "ok", inactiveDays, thresholdDays, daysUntilDue: thresholdDays - inactiveDays, referenceDate };
  }

  let nextAction: string;
  let nextActionTaskId: string | null = null;
  let estimateMinutes: number;
  if (dependencyDelay) {
    nextAction = signals.firstWaitingTitle ? `Follow up on "${signals.firstWaitingTitle}"` : "Follow up on the items you are waiting for";
    estimateMinutes = 15;
  } else if (hasBlocker) {
    nextAction = "Review the blocker and decide: resolve, delegate, or pause intentionally";
    estimateMinutes = 20;
  } else if (input.suggestedTask) {
    nextAction = input.suggestedTask.title;
    nextActionTaskId = input.suggestedTask.id;
    estimateMinutes = input.suggestedTask.estimateMinutes ?? 45;
  } else if (b.nextStep) {
    nextAction = b.nextStep;
    estimateMinutes = 45;
  } else {
    nextAction = "Review the current status and choose the next step";
    estimateMinutes = 20;
  }

  const atStake = input.nextMilestone
    ? `Milestone "${input.nextMilestone.title}"${input.nextMilestone.dueDate ? ` (due ${formatDate(input.nextMilestone.dueDate, { year: true })})` : ""}`
    : signals.overdueCount > 0
      ? `${signals.overdueCount} overdue task${signals.overdueCount === 1 ? "" : "s"}`
      : null;

  const kind: AlertDraft["kind"] = hasBlocker ? "blocker_check" : "inactivity";
  const severity: AlertDraft["severity"] =
    inactiveDays >= thresholdDays * 2 && (b.priority === "p0" || b.priority === "p1") ? "critical" : hasBlocker ? "info" : "attention";

  const opening = signals.lastMeaningfulAt
    ? `${b.name} has had no meaningful progress for ${inactiveDays} day${inactiveDays === 1 ? "" : "s"}.`
    : `${b.name} has no meaningful progress recorded yet (tracking started ${inactiveDays} day${inactiveDays === 1 ? "" : "s"} ago).`;
  const lines = [opening];
  if (input.primaryWhy) lines.push(`Remember why you started: ${input.primaryWhy}`);
  if (b.strategicObjective) lines.push(`Current strategic goal: ${b.strategicObjective}`);
  if (hasBlocker) lines.push(`Blocker: ${b.blockers?.trim() || "marked as blocked"}`);
  else if (dependencyDelay) lines.push("Open work is waiting on others.");
  if (atStake) lines.push(`At stake: ${atStake}.`);
  lines.push(`Suggested next action: ${nextAction} (about ${estimateMinutes} min).`);

  return {
    state: "due",
    inactiveDays,
    thresholdDays,
    referenceDate,
    alert: {
      kind,
      dedupeKey: `${kind}:${b.id}:${referenceDate}`,
      severity,
      title: hasBlocker ? `${b.name} is blocked — worth a check-in` : `${b.name} needs your attention`,
      body: lines.join("\n"),
      context: {
        businessId: b.id,
        inactiveDays,
        thresholdDays,
        why: input.primaryWhy,
        strategicGoal: b.strategicObjective,
        blocker: hasBlocker ? b.blockers?.trim() || "Marked as blocked" : null,
        atStake,
        nextAction,
        nextActionTaskId,
        estimateMinutes,
        dependencyDelay,
        referenceDate,
      },
    },
  };
}
