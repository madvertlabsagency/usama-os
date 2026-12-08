"use server";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { businesses, focusDeferrals, kpiMeasurements, kpis, timeEntries, weeklyTargets } from "@/db/schema";
import { runAction, UserError } from "@/lib/action";
import { isISODate, startOfWeek } from "@/lib/dates";
import { logActivity } from "@/lib/domain/activity";
import { carryForward, upsertDailyPlan, upsertWeekPlan } from "@/lib/domain/planning";
import { recordReversible, snapshot } from "@/lib/domain/reversible";
import { getTask, updateTask } from "@/lib/domain/tasks";
import { optDate, optNumber, optText, optUuid } from "@/lib/validation";

const isoDate = z.string().refine(isISODate, "Invalid date");
const uuid = z.uuid();

async function assertBusiness(tx: Parameters<Parameters<typeof runAction>[0]>[0]["tx"], ownerId: string, id: string | null | undefined) {
  if (!id) return;
  const [b] = await tx.select({ id: businesses.id }).from(businesses).where(and(eq(businesses.ownerId, ownerId), eq(businesses.id, id))).limit(1);
  if (!b) throw new UserError("Business not found.");
}

const weekPlanSchema = z.object({
  topOutcomes: z.array(z.string().trim().max(300)).max(10).optional(),
  focusBusinessIds: z.array(z.uuid()).max(20).optional(),
  availableHours: optNumber.optional(),
  learningHours: optNumber.optional(),
  notes: optText().optional(),
  status: z.enum(["draft", "approved"]).optional(),
});

export async function saveWeekPlanAction(weekStart: string, input: z.input<typeof weekPlanSchema>) {
  return runAction(async ({ tx, user }) => {
    const ws = startOfWeek(isoDate.parse(weekStart), 1);
    const data = weekPlanSchema.parse(input);
    if (data.topOutcomes) data.topOutcomes = data.topOutcomes.filter(Boolean);
    for (const id of data.focusBusinessIds ?? []) await assertBusiness(tx, user.id, id);
    await upsertWeekPlan(tx, user.id, ws, { ...data, availableHours: data.availableHours ?? undefined, learningHours: data.learningHours ?? undefined } as never);
    return { weekStart: ws };
  }, { message: input.status === "approved" ? "Week plan approved" : "Week plan saved" });
}

const targetSchema = z.object({
  title: z.string().trim().min(1, "Describe the target").max(300),
  businessId: optUuid,
  kind: z.enum(["growth", "maintenance"]).default("growth"),
  targetValue: optNumber,
  currentValue: optNumber,
  unit: optText(40),
  estimatedHours: optNumber,
  notes: optText(2000),
  status: z.enum(["planned", "in_progress", "achieved", "missed", "carried_over", "dropped"]).default("planned"),
});

export async function saveTargetAction(weekStart: string, id: string | null, input: Record<string, unknown> | FormData) {
  const raw = input instanceof FormData ? Object.fromEntries(input) : input;
  return runAction(async ({ tx, user }) => {
    const data = targetSchema.parse(raw);
    await assertBusiness(tx, user.id, data.businessId);
    const ws = startOfWeek(isoDate.parse(weekStart), 1);
    if (id) {
      const [before] = await tx.select().from(weeklyTargets).where(and(eq(weeklyTargets.ownerId, user.id), eq(weeklyTargets.id, uuid.parse(id)))).limit(1);
      if (!before) throw new UserError("Target not found.");
      const [after] = await tx.update(weeklyTargets).set({ ...data, updatedAt: new Date() }).where(eq(weeklyTargets.id, before.id)).returning();
      if (after.status === "achieved" && before.status !== "achieved") {
        await logActivity(tx, user.id, { businessId: after.businessId, entityType: "weekly_target", entityId: after.id, action: "weekly_target.achieved", summary: `Weekly target achieved: ${after.title}` });
      }
      const reversibleId = await recordReversible(tx, user.id, { source: "user", label: `Edit target "${after.title}"`, operations: [{ entity: "weekly_target", id: after.id, op: "update", before: snapshot(before, data), after: snapshot(after, data) }] });
      return { id: after.id, reversibleId };
    }
    const [row] = await tx.insert(weeklyTargets).values({ ...data, ownerId: user.id, weekStart: ws }).returning();
    await logActivity(tx, user.id, { businessId: row.businessId, entityType: "weekly_target", entityId: row.id, action: "weekly_target.created", summary: `Weekly target: ${row.title}` });
    return { id: row.id };
  }, { message: id ? "Target updated" : "Target added" });
}

export async function deleteTargetAction(id: string) {
  return runAction(async ({ tx, user }) => {
    const [row] = await tx.delete(weeklyTargets).where(and(eq(weeklyTargets.ownerId, user.id), eq(weeklyTargets.id, uuid.parse(id)))).returning();
    if (!row) throw new UserError("Target not found.");
    const reversibleId = await recordReversible(tx, user.id, { source: "user", label: "Delete weekly target", operations: [{ entity: "weekly_target", id: row.id, op: "delete", before: row as unknown as Record<string, unknown> }] });
    return { reversibleId };
  }, { message: "Target removed" });
}

export async function carryForwardAction(fromWeek: string, taskIds: string[], targetIds: string[]) {
  return runAction(async ({ tx, user }) => {
    const moved = await carryForward(tx, user.id, startOfWeek(isoDate.parse(fromWeek), 1), z.array(uuid).parse(taskIds), z.array(uuid).parse(targetIds));
    return { moved };
  }, { message: "Carried forward to next week" });
}

const deferSchema = z.object({
  scope: z.enum(["week", "not_now"]),
  title: z.string().trim().min(1).max(300),
  reason: optText(1000),
  revisitOn: optDate,
  taskId: optUuid,
  businessId: optUuid,
  weekStart: optDate,
});

/** "Not This Week" / "Not Now": park something deliberately, with a reason and a revisit date. */
export async function deferAction(input: z.input<typeof deferSchema>) {
  return runAction(async ({ tx, user, today }) => {
    const data = deferSchema.parse(input);
    await assertBusiness(tx, user.id, data.businessId);
    let reversibleId: string | null = null;
    if (data.taskId) {
      const t = await getTask(tx, user.id, data.taskId);
      if (!t) throw new UserError("Task not found.");
      const res = await updateTask(tx, user.id, t.id, { status: "backlog", plannedFor: null, dueDate: data.scope === "week" ? t.dueDate : t.dueDate }, { today, actor: "user" });
      reversibleId = res.reversibleId;
    }
    const [row] = await tx
      .insert(focusDeferrals)
      .values({ ownerId: user.id, scope: data.scope, title: data.title, reason: data.reason, revisitOn: data.revisitOn, taskId: data.taskId, businessId: data.businessId, weekStart: data.scope === "week" ? startOfWeek(data.weekStart ?? today, 1) : null })
      .returning();
    await logActivity(tx, user.id, { businessId: data.businessId ?? null, entityType: "deferral", entityId: row.id, action: `deferral.${data.scope}`, summary: `${data.scope === "week" ? "Not this week" : "Not now"}: ${data.title}` });
    return { id: row.id, reversibleId };
  }, { message: input.scope === "week" ? "Moved to Not This Week" : "Parked in Not Now" });
}

export async function releaseDeferralAction(id: string) {
  return runAction(async ({ tx, user }) => {
    const [row] = await tx.update(focusDeferrals).set({ status: "released" }).where(and(eq(focusDeferrals.ownerId, user.id), eq(focusDeferrals.id, uuid.parse(id)))).returning();
    if (!row) throw new UserError("Not found.");
    return { id };
  }, { message: "Brought back" });
}

const dailySchema = z.object({
  topOutcomes: z.array(z.string().trim().max(300)).max(5).optional(),
  notes: optText().optional(),
  eveningAccomplished: optText().optional(),
  eveningUnfinished: optText().optional(),
  eveningBlockers: optText().optional(),
  eveningTomorrow: optText().optional(),
  reviewed: z.boolean().optional(),
});

export async function saveDailyPlanAction(date: string, input: z.input<typeof dailySchema>) {
  return runAction(async ({ tx, user }) => {
    const data = dailySchema.parse(input);
    const { reviewed, ...rest } = data;
    if (rest.topOutcomes) rest.topOutcomes = rest.topOutcomes.filter(Boolean);
    await upsertDailyPlan(tx, user.id, isoDate.parse(date), { ...rest, ...(reviewed ? { reviewedAt: new Date() } : {}) });
    return { date };
  }, { message: input.reviewed ? "Day reviewed. Well done for closing the loop." : "Saved" });
}

/** Accept the suggested plan: schedule the chosen tasks for the given day. */
export async function acceptPlanAction(date: string, taskIds: string[]) {
  return runAction(async ({ tx, user, today }) => {
    const d = isoDate.parse(date);
    const ids = z.array(uuid).max(50).parse(taskIds);
    const reversibleIds: string[] = [];
    for (const id of ids) {
      const t = await getTask(tx, user.id, id);
      if (!t || t.plannedFor === d) continue;
      const res = await updateTask(tx, user.id, id, { plannedFor: d, status: t.status === "backlog" || t.status === "inbox" ? "planned" : undefined }, { today, actor: "user" });
      if (res.reversibleId) reversibleIds.push(res.reversibleId);
    }
    return { count: ids.length, reversibleIds };
  }, { message: "Today's plan is set" });
}

const timeSchema = z.object({
  date: isoDate,
  minutes: z.coerce.number().int().min(1).max(24 * 60),
  businessId: optUuid,
  taskId: optUuid,
  description: optText(500),
  kind: z.enum(["work", "meeting", "learning", "admin"]).default("work"),
  workType: optText(40),
});

/** Log a work session. Work on a business counts as meaningful progress. */
export async function logTimeAction(input: Record<string, unknown> | FormData) {
  const raw = input instanceof FormData ? Object.fromEntries(input) : input;
  return runAction(async ({ tx, user }) => {
    const data = timeSchema.parse(raw);
    await assertBusiness(tx, user.id, data.businessId);
    if (data.taskId && !(await getTask(tx, user.id, data.taskId))) throw new UserError("Task not found.");
    const meaningful = data.kind === "work" && Boolean(data.businessId);
    const [row] = await tx.insert(timeEntries).values({ ...data, ownerId: user.id, isMeaningful: meaningful, source: "manual" }).returning();
    await logActivity(tx, user.id, {
      businessId: data.businessId,
      entityType: "time_entry",
      entityId: row.id,
      action: meaningful ? "work_session.logged" : "time.logged",
      summary: `${data.minutes} min${data.description ? `: ${data.description}` : ""}`,
      meaningful,
    });
    const reversibleId = await recordReversible(tx, user.id, { source: "user", label: "Log time", operations: [{ entity: "time_entry", id: row.id, op: "create" }] });
    return { id: row.id, reversibleId };
  }, { message: "Time logged" });
}

const measurementSchema = z.object({ date: isoDate, value: z.coerce.number().finite(), note: optText(500) });

/** Record a real KPI value. Improvement vs the previous value counts as meaningful progress. */
export async function logKpiAction(kpiId: string, input: z.input<typeof measurementSchema>) {
  return runAction(async ({ tx, user }) => {
    const data = measurementSchema.parse(input);
    const [kpi] = await tx.select().from(kpis).where(and(eq(kpis.ownerId, user.id), eq(kpis.id, uuid.parse(kpiId)))).limit(1);
    if (!kpi) throw new UserError("KPI not found.");
    const prev = await tx.select().from(kpiMeasurements).where(and(eq(kpiMeasurements.ownerId, user.id), eq(kpiMeasurements.kpiId, kpi.id))).orderBy(kpiMeasurements.date);
    const last = prev.filter((m) => m.date <= data.date).at(-1);
    const [row] = await tx.insert(kpiMeasurements).values({ ownerId: user.id, kpiId: kpi.id, ...data }).returning();
    const improved = last ? (kpi.direction === "decrease" ? data.value < last.value : data.value > last.value) : false;
    await logActivity(tx, user.id, {
      businessId: kpi.businessId,
      entityType: "kpi_measurement",
      entityId: row.id,
      action: improved ? "kpi.improved" : "kpi.recorded",
      summary: `${kpi.name}: ${data.value}${kpi.unit ? ` ${kpi.unit}` : ""}`,
    });
    const reversibleId = await recordReversible(tx, user.id, { source: "user", label: "Record KPI value", operations: [{ entity: "kpi_measurement", id: row.id, op: "create" }] });
    return { id: row.id, improved, reversibleId };
  }, { message: "Value recorded" });
}

