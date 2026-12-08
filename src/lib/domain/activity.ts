import { and, desc, eq } from "drizzle-orm";
import type { Tx } from "@/db/client";
import { activityEvents } from "@/db/schema";

/**
 * Actions that count as MEANINGFUL execution progress for neglect detection.
 * Administrative activity (opening a workspace, editing notes, creating tasks, changing
 * fields) is logged for history but does NOT reset inactivity timers.
 */
export const MEANINGFUL_ACTIONS = new Set([
  "task.completed",
  "milestone.achieved",
  "milestone.progressed",
  "goal.progressed",
  "goal.achieved",
  "work_session.logged",
  "weekly_target.achieved",
  "decision.recorded",
  "implementation.advanced",
  "kpi.improved",
]);

export type ActivityInput = {
  businessId?: string | null;
  entityType: string;
  entityId?: string | null;
  action: string;
  summary: string;
  actor?: "user" | "ai" | "system";
  metadata?: Record<string, unknown>;
  /** Override the default meaningful classification (e.g. a work session under 15 minutes). */
  meaningful?: boolean;
};

export function isMeaningful(action: string): boolean {
  return MEANINGFUL_ACTIONS.has(action);
}

export async function logActivity(tx: Tx, ownerId: string, input: ActivityInput) {
  await tx.insert(activityEvents).values({
    ownerId,
    businessId: input.businessId ?? null,
    entityType: input.entityType,
    entityId: input.entityId ?? null,
    action: input.action,
    summary: input.summary.slice(0, 500),
    isMeaningful: input.meaningful ?? isMeaningful(input.action),
    actor: input.actor ?? "user",
    metadata: input.metadata ?? null,
  });
}

export async function recentActivity(tx: Tx, ownerId: string, opts: { businessId?: string; limit?: number } = {}) {
  const where = opts.businessId
    ? and(eq(activityEvents.ownerId, ownerId), eq(activityEvents.businessId, opts.businessId))
    : eq(activityEvents.ownerId, ownerId);
  return tx
    .select()
    .from(activityEvents)
    .where(where)
    .orderBy(desc(activityEvents.createdAt))
    .limit(opts.limit ?? 50);
}
