import { z } from "zod";

const emptyToNull = (v: unknown) => (v === "" || v === undefined ? null : v);
export const optText = (max = 5000) => z.preprocess(emptyToNull, z.string().trim().max(max).nullable());
export const optDate = z.preprocess(emptyToNull, z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Invalid date").nullable());
export const optTime = z.preprocess(emptyToNull, z.string().regex(/^\d{2}:\d{2}$/, "Invalid time").nullable());
export const optUuid = z.preprocess(emptyToNull, z.uuid().nullable());
export const optInt = z.preprocess(
  (v) => (v === "" || v === undefined || v === null ? null : Number(v)),
  z.number().int().min(0).max(1_000_000).nullable(),
);
export const optNumber = z.preprocess(
  (v) => (v === "" || v === undefined || v === null ? null : Number(v)),
  z.number().finite().nullable(),
);
export const bool = z.preprocess((v) => v === true || v === "true" || v === "on" || v === "1", z.boolean());
export const tags = z.preprocess(
  (v) =>
    Array.isArray(v)
      ? v
      : typeof v === "string"
        ? v
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean)
        : [],
  z.array(z.string().max(40)).max(20),
);

/** Newline- or comma-separated list → string[] (for longer items such as product names). */
export const lines = z.preprocess(
  (v) =>
    Array.isArray(v)
      ? v
      : typeof v === "string"
        ? v
            .split(/\n/)
            .map((s) => s.trim())
            .filter(Boolean)
        : [],
  z.array(z.string().max(200)).max(100),
);

export const priority = z.enum(["p0", "p1", "p2", "p3", "someday", "parked"]);
export const taskStatus = z.enum(["inbox", "backlog", "planned", "in_progress", "waiting", "blocked", "in_review", "completed", "cancelled"]);
export const lifecycle = z.enum(["idea", "research", "planning", "pre_launch", "launching", "operational", "growth", "scaling", "expansion", "paused", "parked", "archived"]);
export const health = z.enum(["on_track", "needs_attention", "at_risk", "blocked", "no_recent_update"]);

export const recurrenceSchema = z
  .object({
    freq: z.enum(["daily", "weekly", "monthly"]),
    interval: z.number().int().min(1).max(12),
    weekdays: z.array(z.number().int().min(0).max(6)).optional(),
  })
  .nullable();

export const taskCreateSchema = z.object({
  title: z.string().trim().min(1, "Title is required").max(300),
  description: optText(),
  businessId: optUuid,
  projectId: optUuid,
  goalId: optUuid,
  milestoneId: optUuid,
  parentTaskId: optUuid,
  priority: priority.default("p2"),
  status: taskStatus.optional(),
  startDate: optDate,
  dueDate: optDate,
  dueTime: optTime,
  plannedFor: optDate,
  estimateMinutes: optInt,
  assigneeId: optUuid,
  waitingOn: optText(200),
  tags: tags.optional(),
  notes: optText(),
  expectedOutcome: optText(1000),
  workType: z.preprocess(emptyToNull, z.enum(["growth", "maintenance", "revenue", "client", "admin", "learning"]).nullable()).optional(),
  recurrence: recurrenceSchema.optional(),
  source: z.string().max(40).optional(),
});

export const taskUpdateSchema = taskCreateSchema.partial().extend({
  actualMinutes: optInt.optional(),
  checklist: z.array(z.object({ id: z.string(), text: z.string().max(300), done: z.boolean() })).max(100).optional(),
  isFocusOutcome: z.boolean().optional(),
});

export const statusUpdateSchema = z.object({
  lifecycleStage: lifecycle.optional(),
  health: health.optional(),
  // "" (Not set) leaves the priority unchanged; a value also confirms it.
  priority: z.preprocess((v) => (v === "" || v === null ? undefined : v), priority.optional()),
  whereNow: optText(),
  recentlyCompleted: optText(),
  workingOn: optText(),
  notWorking: optText(),
  blockers: optText(),
  nextStep: optText(),
  weekOutcome: optText(),
  needsDecision: optText(),
  needsOthers: optText(),
  notNow: optText(),
  nextReviewDate: optDate,
  note: optText(),
});

export const businessCreateSchema = z.object({
  name: z.string().trim().min(1).max(120),
  type: z.string().max(60).default("custom"),
  relationship: z.enum(["owned", "consultancy", "client", "future"]).default("owned"),
  role: optText(200),
  businessModel: optText(1000),
  website: optText(200),
  description: optText(2000),
  mission: optText(1000),
  targetMarkets: tags.optional(),
  strategicObjective: optText(1000),
  whereNow: optText(),
  nextStep: optText(1000),
  priority: z.preprocess((v) => (v === "" || v === "unset" ? null : v), priority.nullable()).default(null),
  lifecycleStage: lifecycle.default("planning"),
  activityThresholdDays: optInt,
  accentColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).default("#6366f1"),
  secondaryColor: z.preprocess((v) => (v === "" ? null : v), z.string().regex(/^#[0-9a-fA-F]{6}$/).nullable()).optional(),
  whyStarted: optText(2000),
  whySuccess: optText(2000),
  whyOpportunity: optText(2000),
  initialMilestones: optText(3000),
  isConfidential: bool.optional(),
  useTemplateFolders: bool.optional(),
  evaluation: z.record(z.string(), z.string().max(2000)).optional(),
});

export const businessSettingsSchema = z.object({
  name: z.string().trim().min(1).max(120),
  shortName: optText(40),
  aliases: tags.optional(),
  role: optText(200),
  businessModel: optText(1000),
  website: optText(200),
  description: optText(3000),
  mission: optText(2000),
  tagline: optText(300),
  targetMarkets: tags.optional(),
  futureMarkets: tags.optional(),
  strategicObjective: optText(1000),
  accentColor: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  secondaryColor: z.preprocess((v) => (v === "" ? null : v), z.string().regex(/^#[0-9a-fA-F]{6}$/).nullable()).optional(),
  offerings: lines.optional(),
  relationship: z.enum(["owned", "consultancy", "client", "future"]),
  isConfidential: bool,
  activityThresholdDays: optInt,
  pausedUntil: optDate,
  pauseReason: optText(500),
  hiddenModules: z.array(z.string()).optional(),
});

export type TaskCreateInput = z.infer<typeof taskCreateSchema>;
export type TaskUpdateInput = z.infer<typeof taskUpdateSchema>;
export type StatusUpdateInput = z.infer<typeof statusUpdateSchema>;

/** Convert FormData into a plain object (multi-value keys become arrays). */
export function formToObject(fd: FormData): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of fd.entries()) {
    if (k.startsWith("$ACTION")) continue;
    const val = typeof v === "string" ? v : v.name;
    if (k.endsWith("[]")) {
      const key = k.slice(0, -2);
      out[key] = [...((out[key] as unknown[]) ?? []), val];
    } else out[k] = val;
  }
  return out;
}

export type ActionResult<T = unknown> = { ok: true; data?: T; message?: string } | { ok: false; error: string; fieldErrors?: Record<string, string> };

export function zodError(e: z.ZodError): ActionResult {
  const fieldErrors: Record<string, string> = {};
  for (const issue of e.issues) fieldErrors[issue.path.join(".")] = issue.message;
  const first = e.issues[0];
  return { ok: false, error: first ? `${first.path.join(".") || "Input"}: ${first.message}` : "Invalid input", fieldErrors };
}
