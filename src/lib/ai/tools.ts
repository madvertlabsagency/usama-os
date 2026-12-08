import { and, asc, desc, eq, ilike, inArray, isNull, or, type SQL } from "drizzle-orm";
import { z } from "zod";
import type { Tx } from "@/db/client";
import { businesses, businessWhys, decisions, goals, ideas, kpiMeasurements, kpis, memoryRecords, milestones, notes, tasks } from "@/db/schema";
import { MEMORY_CATEGORIES, PRIORITIES } from "@/lib/constants";
import { updateBusinessStatus, pauseBusiness } from "@/lib/domain/businesses";
import { getWeekPlan, listWeekTargets, startOfWeek } from "@/lib/domain/planning";
import { loadPortfolio } from "@/lib/domain/portfolio";
import { createTask, getTask, listTasks, softDeleteTask, TASK_VIEWS, updateTask, type TaskView } from "@/lib/domain/tasks";
import { saveEntity } from "@/lib/entities/server";
import { taskCreateSchema, type StatusUpdateInput } from "@/lib/validation";
import type { ISODate } from "@/lib/dates";

/**
 * AI tools and permission enforcement.
 *  read  — runs immediately in every mode.
 *  low   — runs immediately only in "smart_assistant"; otherwise becomes a proposal.
 *  high  — ALWAYS a proposal the founder must approve (deletion, archiving/pausing, bulk,
 *          financial records, priority changes). There is no external-communication tool.
 */
export type Risk = "read" | "low" | "high";
export type PermissionMode = "suggest_only" | "smart_assistant" | "review_required";
export type ToolCtx = { tx: Tx; ownerId: string; tz: string; today: ISODate };
export type ToolOutcome = { result: unknown; reversibleId?: string | null };

export function permissionFor(mode: PermissionMode, risk: Risk): "execute" | "propose" {
  if (risk === "read") return "execute";
  if (risk === "high") return "propose";
  return mode === "smart_assistant" ? "execute" : "propose";
}

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).describe("YYYY-MM-DD in the founder's time zone");
const bizRef = z.string().min(1).max(120).describe("Business name, short name or slug");
const taskId = z.uuid().describe("Task id from list_tasks or get_business");
const priority = z.enum(["p0", "p1", "p2", "p3"]);

async function resolveBusiness(ctx: ToolCtx, ref: string | undefined | null) {
  if (!ref) return null;
  const q = ref.trim().toLowerCase();
  const all = await ctx.tx.select().from(businesses).where(and(eq(businesses.ownerId, ctx.ownerId), isNull(businesses.deletedAt)));
  const hit =
    all.find((b) => b.slug === q || b.name.toLowerCase() === q || b.shortName?.toLowerCase() === q || b.aliases.some((a) => a.toLowerCase() === q)) ??
    all.find((b) => b.name.toLowerCase().includes(q) || q.includes(b.name.toLowerCase()));
  if (!hit) throw new Error(`No business matches "${ref}". Known: ${all.map((b) => b.name).join(", ")}`);
  return hit;
}

async function ownTask(ctx: ToolCtx, id: string) {
  const t = await getTask(ctx.tx, ctx.ownerId, id);
  if (!t) throw new Error("Task not found.");
  return t;
}

type ToolDef<S extends z.ZodType> = {
  name: string;
  description: string;
  risk: Risk;
  schema: S;
  summarize: (input: z.infer<S>) => string;
  run: (ctx: ToolCtx, input: z.infer<S>) => Promise<ToolOutcome>;
};
const tool = <S extends z.ZodType>(d: ToolDef<S>) => d;

export const TOOLS = [
  tool({
    name: "get_portfolio",
    description: "Current state of every business: priority (null = not set), stage, health with reasons, days since meaningful progress, next step, blockers, confidentiality. Use this before recommending focus.",
    risk: "read",
    schema: z.object({}),
    summarize: () => "Read portfolio",
    run: async (ctx) => {
      const p = await loadPortfolio(ctx.tx, ctx.ownerId, ctx.tz);
      return {
        result: p.map((e) => ({
          name: e.business.name,
          slug: e.business.slug,
          priority: e.business.priority,
          priorityConfirmed: e.business.priorityConfirmed,
          stage: e.business.lifecycleStage,
          confidential: e.business.isConfidential,
          health: e.assessment.health,
          healthReasons: e.assessment.reasons,
          pulseSection: e.section,
          inactivity: e.inactivity.state === "exempt" ? { exempt: e.inactivity.reason } : { daysSinceMeaningfulProgress: e.inactivity.inactiveDays, thresholdDays: e.inactivity.thresholdDays, overdue: e.inactivity.state === "due" },
          momentum: e.momentum.explanation,
          nextStep: e.business.nextStep,
          blockers: e.business.blockers,
          pausedUntil: e.business.pausedUntil,
        })),
      };
    },
  }),
  tool({
    name: "get_business",
    description: "Details of one business: profile, WHY answers, current status, open goals and milestones, open tasks, KPI definitions with recorded values.",
    risk: "read",
    schema: z.object({ business: bizRef }),
    summarize: (i) => `Read ${i.business}`,
    run: async (ctx, i) => {
      const b = (await resolveBusiness(ctx, i.business))!;
      const [whys, gs, ms, openTasks, ks] = await Promise.all([
        ctx.tx.select({ kind: businessWhys.kind, content: businessWhys.content, isPrimary: businessWhys.isPrimary }).from(businessWhys).where(and(eq(businessWhys.ownerId, ctx.ownerId), eq(businessWhys.businessId, b.id))),
        ctx.tx.select({ id: goals.id, title: goals.title, status: goals.status, targetDate: goals.targetDate }).from(goals).where(and(eq(goals.ownerId, ctx.ownerId), eq(goals.businessId, b.id), isNull(goals.deletedAt))),
        ctx.tx.select({ id: milestones.id, title: milestones.title, status: milestones.status, dueDate: milestones.dueDate }).from(milestones).where(and(eq(milestones.ownerId, ctx.ownerId), eq(milestones.businessId, b.id), isNull(milestones.deletedAt))),
        listTasks(ctx.tx, ctx.ownerId, { view: "all", businessId: b.id, limit: 25 }, ctx.today),
        ctx.tx.select().from(kpis).where(and(eq(kpis.ownerId, ctx.ownerId), eq(kpis.businessId, b.id), isNull(kpis.deletedAt))),
      ]);
      const measures = ks.length ? await ctx.tx.select().from(kpiMeasurements).where(and(eq(kpiMeasurements.ownerId, ctx.ownerId), inArray(kpiMeasurements.kpiId, ks.map((k) => k.id)))).orderBy(desc(kpiMeasurements.date)) : [];
      return {
        result: {
          name: b.name,
          confidential: b.isConfidential,
          description: b.description,
          offerings: b.offerings,
          strategicObjective: b.strategicObjective,
          priority: b.priority,
          stage: b.lifecycleStage,
          status: { whereNow: b.whereNow, workingOn: b.workingOn, blockers: b.blockers, nextStep: b.nextStep, weekOutcome: b.weekOutcome, statusUpdatedAt: b.statusUpdatedAt },
          whys,
          goals: gs,
          milestones: ms,
          openTasks: openTasks.map((t) => ({ id: t.id, title: t.title, status: t.status, priority: t.priority, dueDate: t.dueDate, plannedFor: t.plannedFor })),
          kpis: ks.map((k) => ({ name: k.name, unit: k.unit, latest: measures.find((m) => m.kpiId === k.id) ?? "not recorded" })),
        },
      };
    },
  }),
  tool({
    name: "list_tasks",
    description: "List tasks by view (today, overdue, this_week, waiting, high_priority, unscheduled, completed …), optionally for one business.",
    risk: "read",
    schema: z.object({ view: z.enum(TASK_VIEWS.map(([v]) => v) as [TaskView, ...TaskView[]]).default("all"), business: bizRef.optional(), limit: z.number().int().min(1).max(60).default(30) }),
    summarize: (i) => `List ${i.view} tasks${i.business ? ` for ${i.business}` : ""}`,
    run: async (ctx, i) => {
      const b = await resolveBusiness(ctx, i.business);
      const rows = await listTasks(ctx.tx, ctx.ownerId, { view: i.view, businessId: b?.id ?? null, limit: i.limit }, ctx.today);
      return { result: rows.map((t) => ({ id: t.id, title: t.title, business: t.businessName, status: t.status, priority: t.priority, dueDate: t.dueDate, plannedFor: t.plannedFor, estimateMinutes: t.estimateMinutes, waitingOn: t.waitingOn })) };
    },
  }),
  tool({
    name: "get_week_plan",
    description: "This week's plan: outcomes, focus businesses, available hours and weekly targets.",
    risk: "read",
    schema: z.object({}),
    summarize: () => "Read week plan",
    run: async (ctx) => {
      const ws = startOfWeek(ctx.today);
      const [plan, targets] = await Promise.all([getWeekPlan(ctx.tx, ctx.ownerId, ws), listWeekTargets(ctx.tx, ctx.ownerId, ws)]);
      return { result: { weekStart: ws, plan: plan ? { outcomes: plan.topOutcomes, focusBusinessIds: plan.focusBusinessIds, availableHours: plan.availableHours, status: plan.status } : "No plan yet", targets: targets.map((t) => ({ title: t.target.title, business: t.businessName, status: t.target.status, target: t.target.targetValue, current: t.target.currentValue, unit: t.target.unit })) } };
    },
  }),
  tool({
    name: "search_records",
    description: "Search the founder's own tasks, decisions, ideas, notes and strategic memory by keyword.",
    risk: "read",
    schema: z.object({ query: z.string().min(2).max(100) }),
    summarize: (i) => `Search "${i.query}"`,
    run: async (ctx, i) => {
      const like = `%${i.query.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
      const [ts, ds, is, ns, mem] = await Promise.all([
        ctx.tx.select({ id: tasks.id, title: tasks.title, status: tasks.status }).from(tasks).where(and(eq(tasks.ownerId, ctx.ownerId), isNull(tasks.deletedAt), ilike(tasks.title, like))).limit(10),
        ctx.tx.select({ title: decisions.title, decision: decisions.decision, decidedOn: decisions.decidedOn }).from(decisions).where(and(eq(decisions.ownerId, ctx.ownerId), isNull(decisions.deletedAt), or(ilike(decisions.title, like), ilike(decisions.decision, like)) as SQL)).limit(10),
        ctx.tx.select({ title: ideas.title, status: ideas.status }).from(ideas).where(and(eq(ideas.ownerId, ctx.ownerId), isNull(ideas.deletedAt), ilike(ideas.title, like))).limit(10),
        ctx.tx.select({ title: notes.title, body: notes.body }).from(notes).where(and(eq(notes.ownerId, ctx.ownerId), isNull(notes.deletedAt), or(ilike(notes.title, like), ilike(notes.body, like)) as SQL)).limit(10),
        ctx.tx.select({ title: memoryRecords.title, content: memoryRecords.content, certainty: memoryRecords.certainty }).from(memoryRecords).where(and(eq(memoryRecords.ownerId, ctx.ownerId), isNull(memoryRecords.deletedAt), or(ilike(memoryRecords.title, like), ilike(memoryRecords.content, like)) as SQL)).limit(10),
      ]);
      return { result: { tasks: ts, decisions: ds, ideas: is, notes: ns.map((n) => ({ ...n, body: n.body?.slice(0, 400) })), memory: mem } };
    },
  }),
  tool({
    name: "get_memory",
    description: "The founder's strategic memory (facts, preferences, history). Each item has a certainty label; treat assumptions and AI suggestions as unverified.",
    risk: "read",
    schema: z.object({}),
    summarize: () => "Read strategic memory",
    run: async (ctx) => ({
      result: await ctx.tx
        .select({ title: memoryRecords.title, content: memoryRecords.content, category: memoryRecords.category, certainty: memoryRecords.certainty })
        .from(memoryRecords)
        .where(and(eq(memoryRecords.ownerId, ctx.ownerId), isNull(memoryRecords.deletedAt)))
        .orderBy(desc(memoryRecords.pinned), asc(memoryRecords.category))
        .limit(80),
    }),
  }),

  // ---- low risk writes -------------------------------------------------------
  tool({
    name: "create_task",
    description: "Create a task. Only when the founder asked for it or clearly agreed.",
    risk: "low",
    schema: z.object({ title: z.string().min(1).max(300), business: bizRef.optional(), dueDate: date.optional(), plannedFor: date.optional(), priority: priority.default("p2"), estimateMinutes: z.number().int().min(5).max(960).optional(), notes: z.string().max(2000).optional() }),
    summarize: (i) => `Create task "${i.title}"${i.business ? ` (${i.business})` : ""}${i.dueDate ? `, due ${i.dueDate}` : ""}`,
    run: async (ctx, i) => {
      const b = await resolveBusiness(ctx, i.business);
      const t = await createTask(ctx.tx, ctx.ownerId, taskCreateSchema.parse({ title: i.title, businessId: b?.id ?? null, dueDate: i.dueDate ?? null, plannedFor: i.plannedFor ?? null, priority: i.priority, estimateMinutes: i.estimateMinutes ?? null, notes: i.notes ?? null, source: "ai" }), { actor: "ai", today: ctx.today });
      return { result: { created: t.id, title: t.title } };
    },
  }),
  tool({
    name: "update_task",
    description: "Reschedule or re-prioritise one task, or change its status (not delete/complete).",
    risk: "low",
    schema: z.object({ taskId, dueDate: date.nullable().optional(), plannedFor: date.nullable().optional(), priority: priority.optional(), status: z.enum(["backlog", "planned", "in_progress", "waiting", "blocked"]).optional(), waitingOn: z.string().max(200).optional() }),
    summarize: (i) => `Update task ${i.taskId.slice(0, 8)}: ${Object.keys(i).filter((k) => k !== "taskId").join(", ")}`,
    run: async (ctx, i) => {
      await ownTask(ctx, i.taskId);
      const { taskId: id, ...patch } = i;
      const res = await updateTask(ctx.tx, ctx.ownerId, id, patch, { today: ctx.today, actor: "ai" });
      return { result: { updated: id, title: res.task.title }, reversibleId: res.reversibleId };
    },
  }),
  tool({
    name: "complete_task",
    description: "Mark a task completed — only when the founder says it is done.",
    risk: "low",
    schema: z.object({ taskId }),
    summarize: (i) => `Complete task ${i.taskId.slice(0, 8)}`,
    run: async (ctx, i) => {
      await ownTask(ctx, i.taskId);
      const res = await updateTask(ctx.tx, ctx.ownerId, i.taskId, { status: "completed" }, { today: ctx.today, actor: "ai" });
      return { result: { completed: res.task.title }, reversibleId: res.reversibleId };
    },
  }),
  tool({
    name: "record_decision",
    description: "Record a decision the founder has made, with the rationale they gave.",
    risk: "low",
    schema: z.object({ title: z.string().min(1).max(300), decision: z.string().min(1).max(4000), rationale: z.string().max(4000).optional(), business: bizRef.optional() }),
    summarize: (i) => `Record decision "${i.title}"`,
    run: async (ctx, i) => {
      const b = await resolveBusiness(ctx, i.business);
      const r = await saveEntity(ctx.tx, ctx.ownerId, "decision", null, { title: i.title, decision: i.decision, rationale: i.rationale ?? null, businessId: b?.id ?? null, decidedOn: ctx.today, status: "decided" }, { tz: ctx.tz, actor: "ai" });
      return { result: { saved: i.title }, reversibleId: r.reversibleId };
    },
  }),
  tool({
    name: "capture_idea",
    description: "Save an idea for later evaluation (does not start any work).",
    risk: "low",
    schema: z.object({ title: z.string().min(1).max(300), description: z.string().max(4000).optional(), business: bizRef.optional() }),
    summarize: (i) => `Capture idea "${i.title}"`,
    run: async (ctx, i) => {
      const b = await resolveBusiness(ctx, i.business);
      const r = await saveEntity(ctx.tx, ctx.ownerId, "idea", null, { title: i.title, description: i.description ?? null, businessId: b?.id ?? null }, { tz: ctx.tz, actor: "ai" });
      return { result: { saved: i.title }, reversibleId: r.reversibleId };
    },
  }),
  tool({
    name: "add_note",
    description: "Save a note.",
    risk: "low",
    schema: z.object({ title: z.string().min(1).max(300), body: z.string().min(1).max(10000), business: bizRef.optional() }),
    summarize: (i) => `Add note "${i.title}"`,
    run: async (ctx, i) => {
      const b = await resolveBusiness(ctx, i.business);
      const r = await saveEntity(ctx.tx, ctx.ownerId, "note", null, { title: i.title, body: i.body, businessId: b?.id ?? null }, { tz: ctx.tz, actor: "ai" });
      return { result: { saved: i.title }, reversibleId: r.reversibleId };
    },
  }),
  tool({
    name: "save_memory",
    description: "Remember something long-term about the founder. Use certainty 'confirmed_fact' or 'preference' only for what the founder stated; otherwise 'ai_suggestion' or 'assumption'.",
    risk: "low",
    schema: z.object({ title: z.string().min(1).max(200), content: z.string().min(1).max(4000), category: z.enum(MEMORY_CATEGORIES.map(([k]) => k) as [string, ...string[]]), certainty: z.enum(["confirmed_fact", "preference", "historical", "ai_suggestion", "assumption"]) }),
    summarize: (i) => `Remember "${i.title}" (${i.certainty.replace(/_/g, " ")})`,
    run: async (ctx, i) => {
      const r = await saveEntity(ctx.tx, ctx.ownerId, "memory", null, { ...i, source: "ai" }, { tz: ctx.tz, actor: "ai" });
      return { result: { saved: i.title }, reversibleId: r.reversibleId };
    },
  }),
  tool({
    name: "update_business_status",
    description: "Write the founder's own report of where a business stands (text fields only; never health or priority).",
    risk: "low",
    schema: z.object({ business: bizRef, whereNow: z.string().max(3000).optional(), workingOn: z.string().max(3000).optional(), blockers: z.string().max(3000).optional(), nextStep: z.string().max(1000).optional(), weekOutcome: z.string().max(1000).optional() }),
    summarize: (i) => `Update status of ${i.business}`,
    run: async (ctx, i) => {
      const b = (await resolveBusiness(ctx, i.business))!;
      const { business: _b, ...fields } = i;
      void _b;
      const res = await updateBusinessStatus(ctx.tx, ctx.ownerId, b.id, fields as StatusUpdateInput, { actor: "ai" });
      return { result: { updated: b.name }, reversibleId: res.reversibleId };
    },
  }),

  // ---- high risk: always needs approval ---------------------------------------
  tool({
    name: "set_business_priority",
    description: "Change a business's strategic priority. Always requires the founder's approval.",
    risk: "high",
    schema: z.object({ business: bizRef, priority: z.enum(PRIORITIES.map(([k]) => k) as [string, ...string[]]), reason: z.string().min(1).max(1000) }),
    summarize: (i) => `Set ${i.business} priority to ${i.priority.toUpperCase()} — ${i.reason}`,
    run: async (ctx, i) => {
      const b = (await resolveBusiness(ctx, i.business))!;
      const res = await updateBusinessStatus(ctx.tx, ctx.ownerId, b.id, { priority: i.priority } as StatusUpdateInput, { actor: "ai" });
      return { result: { updated: b.name, priority: i.priority }, reversibleId: res.reversibleId };
    },
  }),
  tool({
    name: "pause_business",
    description: "Pause a business until a date (no alerts or daily recommendations meanwhile). Always requires approval.",
    risk: "high",
    schema: z.object({ business: bizRef, until: date, reason: z.string().max(500) }),
    summarize: (i) => `Pause ${i.business} until ${i.until}`,
    run: async (ctx, i) => {
      const b = (await resolveBusiness(ctx, i.business))!;
      const reversibleId = await pauseBusiness(ctx.tx, ctx.ownerId, b.id, i.until, i.reason, "ai");
      return { result: { paused: b.name, until: i.until }, reversibleId };
    },
  }),
  tool({
    name: "delete_task",
    description: "Delete a task (recoverable with undo). Always requires approval.",
    risk: "high",
    schema: z.object({ taskId }),
    summarize: (i) => `Delete task ${i.taskId.slice(0, 8)}`,
    run: async (ctx, i) => {
      const t = await ownTask(ctx, i.taskId);
      const reversibleId = await softDeleteTask(ctx.tx, ctx.ownerId, t.id, "ai");
      return { result: { deleted: t.title }, reversibleId };
    },
  }),
  tool({
    name: "reschedule_tasks",
    description: "Move several tasks to one date at once. Always requires approval.",
    risk: "high",
    schema: z.object({ taskIds: z.array(taskId).min(2).max(30), plannedFor: date }),
    summarize: (i) => `Move ${i.taskIds.length} tasks to ${i.plannedFor}`,
    run: async (ctx, i) => {
      const ids: string[] = [];
      for (const id of i.taskIds) {
        await ownTask(ctx, id);
        const r = await updateTask(ctx.tx, ctx.ownerId, id, { plannedFor: i.plannedFor }, { today: ctx.today, actor: "ai" });
        if (r.reversibleId) ids.push(r.reversibleId);
      }
      return { result: { moved: i.taskIds.length }, reversibleId: ids[0] ?? null };
    },
  }),
  tool({
    name: "record_transaction",
    description: "Record an income or expense the founder reported. Never estimate amounts or exchange rates. Always requires approval.",
    risk: "high",
    schema: z.object({ kind: z.enum(["income", "expense"]), amount: z.number().positive(), currency: z.enum(["PKR", "USD", "AED", "EUR"]), description: z.string().min(1).max(300), date, business: bizRef.optional(), status: z.enum(["paid", "pending"]).default("paid") }),
    summarize: (i) => `Record ${i.kind} ${i.currency} ${i.amount} — ${i.description}`,
    run: async (ctx, i) => {
      const b = await resolveBusiness(ctx, i.business);
      const r = await saveEntity(ctx.tx, ctx.ownerId, "transaction", null, { kind: i.kind, amount: i.amount, currency: i.currency, description: i.description, date: i.date, status: i.status, businessId: b?.id ?? null }, { tz: ctx.tz, actor: "ai" });
      return { result: { saved: i.description }, reversibleId: r.reversibleId };
    },
  }),
] as const;

export type AnyTool = (typeof TOOLS)[number];
export const TOOL_BY_NAME = new Map<string, AnyTool>(TOOLS.map((t) => [t.name, t]));

/** JSON-schema tool list for the model. Order is fixed so prompt caching stays valid. */
export function toolSchemas() {
  return TOOLS.map((t) => {
    const schema = z.toJSONSchema(t.schema) as Record<string, unknown>;
    delete schema.$schema;
    return { name: t.name, description: `${t.description}${t.risk === "high" ? " [Needs approval]" : ""}`, input_schema: { type: "object" as const, ...schema } };
  });
}
