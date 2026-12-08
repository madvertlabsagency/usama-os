import { describe, expect, it } from "vitest";
import { DEFAULT_THRESHOLDS, evaluateInactivity, thresholdFor, type InactivityInput } from "@/lib/intelligence/inactivity";
import { nextRevision } from "@/lib/intelligence/revision";
import { addDays, startOfWeek, todayISO } from "@/lib/dates";

const now = new Date("2026-12-08T07:00:00Z"); // 12:00 in Karachi
function input(over: Partial<InactivityInput["business"]> = {}, lastDaysAgo: number | null = 10): InactivityInput {
  return {
    business: {
      id: "b1", name: "Markhor Patches", priority: "p1", lifecycleStage: "growth", pausedUntil: null,
      activityThresholdDays: null, health: "on_track", blockers: null, nextStep: "Finalize PVC pricing",
      strategicObjective: null, createdAt: new Date("2026-01-01T00:00:00Z"), ...over,
    },
    thresholds: DEFAULT_THRESHOLDS,
    signals: { lastMeaningfulAt: lastDaysAgo == null ? null : new Date(now.getTime() - lastDaysAgo * 86400_000), overdueCount: 0, openTaskCount: 1, waitingCount: 0, blockedTaskCount: 0 },
    primaryWhy: null, nextMilestone: null, suggestedTask: null, now, tz: "Asia/Karachi",
  };
}

describe("inactivity", () => {
  it("uses priority thresholds and lets per-business overrides win", () => {
    expect(thresholdFor({ priority: "p0", activityThresholdDays: null }, DEFAULT_THRESHOLDS)).toBe(2);
    expect(thresholdFor({ priority: null, activityThresholdDays: null }, DEFAULT_THRESHOLDS)).toBe(7);
    expect(thresholdFor({ priority: "p3", activityThresholdDays: 3 }, DEFAULT_THRESHOLDS)).toBe(3);
  });
  it("flags a p1 business after 4 quiet days with an explainable next action", () => {
    const r = evaluateInactivity(input());
    expect(r.state).toBe("due");
    if (r.state === "due") expect(r.alert.body).toContain("Finalize PVC pricing");
  });
  it("stays ok inside the threshold", () => {
    expect(evaluateInactivity(input({}, 1)).state).toBe("ok");
  });
  it("never alerts for parked, someday, or paused ventures", () => {
    expect(evaluateInactivity(input({ lifecycleStage: "parked" })).state).toBe("exempt");
    expect(evaluateInactivity(input({ priority: "someday" })).state).toBe("exempt");
    expect(evaluateInactivity(input({ pausedUntil: "2027-01-01" })).state).toBe("exempt");
  });
  it("doubles patience when the business is blocked externally", () => {
    const r = evaluateInactivity(input({ blockers: "Waiting for supplier samples" }, 5));
    expect(r.state).toBe("ok");
  });
});

describe("dates", () => {
  it("computes today in Karachi and weeks starting Monday", () => {
    expect(todayISO("Asia/Karachi", new Date("2026-12-07T20:30:00Z"))).toBe("2026-12-08");
    expect(startOfWeek("2026-12-10", 1)).toBe("2026-12-07");
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
  });
});

describe("spaced revision", () => {
  it("restarts on weak understanding and extends on strong", () => {
    expect(nextRevision("2026-12-08", 3, 1)).toBe("2026-12-09");
    expect(nextRevision("2026-12-08", 1, 3)).toBe("2026-12-09");
    expect(nextRevision("2026-12-08", 1, 5)).toBe("2026-12-11");
  });
});
