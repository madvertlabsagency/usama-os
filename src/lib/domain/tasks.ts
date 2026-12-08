import { and, asc, desc, eq, gte, ilike, inArray, isNotNull, isNull, lt, lte, ne, notInArray, or, sql, type SQL } from "drizzle-orm";
import type { Tx } from "@/db/client";
import { businesses, projects, tasks, teamMembers, type Recurrence, type Task } from "@/db/schema";
import { addDays, addMonths, startOfWeek, weekdayOf, type ISODate } from "@/lib/dates";
import type { TaskCreateInput, TaskUpdateInput } from "@/lib/validation";
import { logActivity } from "./activity";
import { recordReversible, snapshot } from "./reversible";

export type Actor = "user" | "ai" | "system";
type Opts = { actor?: Actor; today: ISODate; recordUndo?: boolean };

const CLOSED = ["completed", "cancelled"] as const;

export async function getTask(tx: Tx, ownerId: string, id: string) {
  const [t] = await tx.select().from(tasks).where(and(eq(tasks.id, id), eq(tasks.ownerId, ownerId), isNull(tasks.deletedAt))).limit(1);
  return t ?? null;
}

export async function createTask(tx: Tx, ownerId: string, input: TaskCreateInput, opts: Opts): Promise<Task> {
  const status = input.status ?? (input.dueDate || input.plannedFor ? "planned" : "backlog");
  if (input.businessId) await assertOwned(tx, ownerId, "business", input.businessId);
  if (input.projectId) await assertOwned(tx, ownerId, "project", input.projectId);
  const [task] = await tx
    .insert(tasks)
    .values({
      ownerId,
      title: input.title,
      description: input.description ?? null,
      businessId: input.businessId ?? null,
      projectId: input.projectId ?? null,
      goalId: input.goalId ?? null,
      milestoneId: input.milestoneId ?? null,
      parentTaskId: input.parentTaskId ?? null,
      priority: input.priority ?? "p2",
      status,
      startDate: input.startDate ?? null,
      dueDate: input.dueDate ?? null,
      dueTime: input.dueTime ?? null,
      plannedFor: input.plannedFor ?? null,
      estimateMinutes: input.estimateMinutes ?? null,
      assigneeId: input.assigneeId ?? null,
      waitingOn: input.waitingOn ?? null,
      tags: input.tags ?? [],
      notes: input.notes ?? null,
      expectedOutcome: input.expectedOutcome ?? null,
      workType: input.workType ?? null,
      recurrence: input.recurrence ?? null,
      source: input.source ?? (opts.actor === "ai" ? "ai" : "manual"),
      completedAt: status === "completed" ? new Date() : null,
      sortOrder: Date.now() / 1000,
    })
    .returning();
  await logActivity(tx, ownerId, {
    businessId: task.businessId,
    entityType: "task",
    entityId: task.id,
    action: status === "completed" ? "task.completed" : "task.created",
    summary: status === "completed" ? `Completed: ${task.title}` : `Task added: ${task.title}`,
    actor: opts.actor,
  });
  return task;
}

async function assertOwned(tx: Tx, ownerId: string, kind: "business" | "project", id: string) {
  const table = kind === "business" ? businesses : projects;
  const [row] = await tx.select({ id: table.id }).from(table).where(and(eq(table.id, id), eq(table.ownerId, ownerId))).limit(1);
  if (!row) throw new Error(`Unknown ${kind}.`);
}

export function nextOccurrence(rec: Recurrence, from: ISODate): ISODate {
  const interval = Math.max(1, rec.interval || 1);
  if (rec.freq === "daily") return addDays(from, interval);
  if (rec.freq === "monthly") return addMonths(from, interval);
  if (rec.weekdays?.length) {
    for (let i = 1; i <= 7 * interval + 7; i++) {
      const cand = addDays(from, i);
      const sameWeekBlock = Math.floor((i - 1) / 7) % interval === 0 || interval === 1;
      if (rec.weekdays.includes(weekdayOf(cand)) && sameWeekBlock) return cand;
    }
  }
  return addDays(from, 7 * interval);
}

export async function updateTask(
  tx: Tx,
  ownerId: string,
  id: string,
  patch: TaskUpdateInput,
  opts: Opts,
): Promise<{ task: Task; before: Task; reversibleId: string | null; spawned: Task | null }> {
  const before = await getTask(tx, ownerId, id);
  if (!before) throw new Error("Task not found.");
  if (patch.businessId) await assertOwned(tx, ownerId, "business", patch.businessId);
  if (patch.projectId) await assertOwned(tx, ownerId, "project", patch.projectId);

  const values: Record<string, unknown> = { ...patch };
  for (const k of Object.keys(values)) if (values[k] === undefined) delete values[k];

  const events: { action: string; summary: string; metadata?: Record<string, unknown> }[] = [];
  if ("dueDate" in values && values.dueDate !== before.dueDate) {
    const newDue = values.dueDate as string | null;
    if (before.dueDate && newDue && newDue > before.dueDate) {
      values.postponeCount = before.postponeCount + 1;
      events.push({ action: "task.postponed", summary: `Postponed "${before.title}" from ${before.dueDate} to ${newDue}`, metadata: { from: before.dueDate, to: newDue } });
    } else {
      events.push({ action: "task.rescheduled", summary: `Deadline for "${before.title}" set to ${newDue ?? "none"}`, metadata: { from: before.dueDate, to: newDue } });
    }
  }
  if (values.priority && values.priority !== before.priority) {
    events.push({ action: "task.priority_changed", summary: `Priority of "${before.title}" ${before.priority.toUpperCase()} → ${String(values.priority).toUpperCase()}` });
  }
  if ("businessId" in values && values.businessId !== before.businessId) {
    events.push({ action: "task.moved", summary: `Moved "${before.title}" to another business` });
  } else if ("projectId" in values && values.projectId !== before.projectId) {
    events.push({ action: "task.moved", summary: `Moved "${before.title}" to another project` });
  }
  let completedNow = false;
  if (values.status && values.status !== before.status) {
    if (values.status === "completed") {
      values.completedAt = new Date();
      completedNow = true;
      events.push({ action: "task.completed", summary: `Completed: ${before.title}` });
    } else if (before.status === "completed") {
      values.completedAt = null;
      events.push({ action: "task.reopened", summary: `Reopened: ${before.title}` });
    } else if (values.status === "waiting") {
      events.push({ action: "task.waiting", summary: `Waiting${values.waitingOn ? ` on ${values.waitingOn}` : ""}: ${before.title}` });
    } else if (values.status === "blocked") {
      events.push({ action: "task.blocked", summary: `Blocked: ${before.title}` });
    } else {
      events.push({ action: "task.status_changed", summary: `"${before.title}" → ${String(values.status).replace("_", " ")}` });
    }
  }

  const [task] = await tx
    .update(tasks)
    .set(values)
    .where(and(eq(tasks.id, id), eq(tasks.ownerId, ownerId)))
    .returning();

  for (const e of events) {
    await logActivity(tx, ownerId, { businessId: task.businessId, entityType: "task", entityId: task.id, actor: opts.actor, ...e });
  }

  let spawned: Task | null = null;
  if (completedNow && before.recurrence) {
    const base = before.dueDate ?? opts.today;
    const nextDue = nextOccurrence(before.recurrence, base < opts.today ? opts.today : base);
    [spawned] = await tx
      .insert(tasks)
      .values({
        ownerId,
        title: before.title,
        description: before.description,
        businessId: before.businessId,
        projectId: before.projectId,
        goalId: before.goalId,
        milestoneId: before.milestoneId,
        priority: before.priority,
        status: "planned",
        dueDate: nextDue,
        dueTime: before.dueTime,
        estimateMinutes: before.estimateMinutes,
        assigneeId: before.assigneeId,
        tags: before.tags,
        expectedOutcome: before.expectedOutcome,
        workType: before.workType,
        recurrence: before.recurrence,
        recurrenceParentId: before.recurrenceParentId ?? before.id,
        sopId: before.sopId,
        checklist: before.checklist.map((c) => ({ ...c, done: false })),
        source: "recurring",
        sortOrder: Date.now() / 1000,
      })
      .returning();
  }

  let reversibleId: string | null = null;
  if (opts.recordUndo !== false) {
    const ops = [{ entity: "task" as const, id, op: "update" as const, before: snapshot(before as unknown as Record<string, unknown>, values), after: values }];
    if (spawned) ops.push({ entity: "task" as const, id: spawned.id, op: "create" as const, before: null, after: null } as never);
    reversibleId = await recordReversible(tx, ownerId, { source: opts.actor ?? "user", label: `Update "${before.title}"`, operations: ops });
  }
  return { task, before, reversibleId, spawned };
}

export async function softDeleteTask(tx: Tx, ownerId: string, id: string, actor: Actor = "user") {
  const before = await getTask(tx, ownerId, id);
  if (!before) throw new Error("Task not found.");
  await tx.update(tasks).set({ deletedAt: new Date() }).where(and(eq(tasks.id, id), eq(tasks.ownerId, ownerId)));
  await logActivity(tx, ownerId, { businessId: before.businessId, entityType: "task", entityId: id, action: "task.deleted", summary: `Deleted: ${before.title}`, actor });
  return recordReversible(tx, ownerId, { source: actor, label: `Delete "${before.title}"`, operations: [{ entity: "task", id, op: "delete" }] });
}

export async function duplicateTask(tx: Tx, ownerId: string, id: string, today: ISODate) {
  const t = await getTask(tx, ownerId, id);
  if (!t) throw new Error("Task not found.");
  return createTask(
    tx,
    ownerId,
    {
      title: `${t.title} (copy)`,
      description: t.description,
      businessId: t.businessId,
      projectId: t.projectId,
      goalId: t.goalId,
      milestoneId: t.milestoneId,
      parentTaskId: t.parentTaskId,
      priority: t.priority,
      status: t.status === "completed" || t.status === "cancelled" ? "backlog" : t.status,
      startDate: t.startDate,
      dueDate: t.dueDate,
      dueTime: t.dueTime,
      plannedFor: t.plannedFor,
      estimateMinutes: t.estimateMinutes,
      assigneeId: t.assigneeId,
      waitingOn: t.waitingOn,
      tags: t.tags,
      notes: t.notes,
      expectedOutcome: t.expectedOutcome,
      workType: t.workType as TaskCreateInput["workType"],
      recurrence: t.recurrence,
    },
    { today },
  );
}

export const TASK_VIEWS = [
  ["all", "All open"],
  ["today", "Today"],
  ["tomorrow", "Tomorrow"],
  ["this_week", "This week"],
  ["next_week", "Next week"],
  ["upcoming", "Upcoming"],
  ["overdue", "Overdue"],
  ["high_priority", "High priority"],
  ["waiting", "Waiting for others"],
  ["delegated", "Delegated"],
  ["blocked", "Blocked"],
  ["unscheduled", "Unscheduled"],
  ["suggested", "Suggested"],
  ["completed", "Completed"],
] as const;

export type TaskView = (typeof TASK_VIEWS)[number][0];

export type TaskFilter = {
  view?: TaskView;
  businessId?: string | null;
  projectId?: string | null;
  goalId?: string | null;
  milestoneId?: string | null;
  priority?: string | null;
  status?: string | null;
  q?: string | null;
  limit?: number;
  includeSubtasks?: boolean;
};

export type TaskRow = Task & {
  businessName: string | null;
  businessColor: string | null;
  businessSecondary: string | null;
  businessLogo: string | null;
  businessSlug: string | null;
  projectName: string | null;
  assigneeName: string | null;
  subtaskCount?: number;
};

export function viewCondition(view: TaskView | undefined, today: ISODate): SQL | undefined {
  const open = notInArray(tasks.status, [...CLOSED]);
  const ws = startOfWeek(today, 1);
  const we = addDays(ws, 6);
  const dueOrPlanned = (from: ISODate, to: ISODate) =>
    or(and(gte(tasks.dueDate, from), lte(tasks.dueDate, to)), and(gte(tasks.plannedFor, from), lte(tasks.plannedFor, to)));
  switch (view) {
    case "today":
      return and(open, or(eq(tasks.dueDate, today), eq(tasks.plannedFor, today)));
    case "tomorrow":
      return and(open, or(eq(tasks.dueDate, addDays(today, 1)), eq(tasks.plannedFor, addDays(today, 1))));
    case "this_week":
      return and(open, dueOrPlanned(ws, we));
    case "next_week":
      return and(open, dueOrPlanned(addDays(ws, 7), addDays(ws, 13)));
    case "upcoming":
      return and(open, gte(tasks.dueDate, addDays(today, 1)), lte(tasks.dueDate, addDays(today, 30)));
    case "overdue":
      return and(open, lt(tasks.dueDate, today));
    case "high_priority":
      return and(open, inArray(tasks.priority, ["p0", "p1"]));
    case "waiting":
      return eq(tasks.status, "waiting");
    case "delegated":
      return and(open, isNotNull(tasks.assigneeId));
    case "blocked":
      return eq(tasks.status, "blocked");
    case "unscheduled":
      return and(open, isNull(tasks.dueDate), isNull(tasks.plannedFor));
    case "suggested":
      return and(open, eq(tasks.source, "seed_suggestion"));
    case "completed":
      return eq(tasks.status, "completed");
    default:
      return open;
  }
}

export async function listTasks(tx: Tx, ownerId: string, filter: TaskFilter, today: ISODate): Promise<TaskRow[]> {
  const conds: (SQL | undefined)[] = [eq(tasks.ownerId, ownerId), isNull(tasks.deletedAt), viewCondition(filter.view, today)];
  if (!filter.includeSubtasks) conds.push(isNull(tasks.parentTaskId));
  if (filter.businessId) conds.push(eq(tasks.businessId, filter.businessId));
  if (filter.projectId) conds.push(eq(tasks.projectId, filter.projectId));
  if (filter.goalId) conds.push(eq(tasks.goalId, filter.goalId));
  if (filter.milestoneId) conds.push(eq(tasks.milestoneId, filter.milestoneId));
  if (filter.priority) conds.push(eq(tasks.priority, filter.priority as Task["priority"]));
  if (filter.status) conds.push(eq(tasks.status, filter.status as Task["status"]));
  if (filter.q) conds.push(or(ilike(tasks.title, `%${filter.q}%`), ilike(tasks.description, `%${filter.q}%`)));
  const order =
    filter.view === "completed"
      ? [desc(tasks.completedAt)]
      : [asc(sql`coalesce(${tasks.dueDate}, ${tasks.plannedFor}, '9999-12-31'::date)`), asc(tasks.priority), asc(tasks.sortOrder)];
  const rows = await tx
    .select({
      task: tasks,
      businessName: businesses.name,
      businessColor: businesses.accentColor,
      businessSecondary: businesses.secondaryColor,
      businessLogo: businesses.logoAssetId,
      businessSlug: businesses.slug,
      projectName: projects.name,
      assigneeName: teamMembers.name,
      subtaskCount: sql<number>`(select count(*)::int from tasks st where st.parent_task_id = ${tasks.id} and st.deleted_at is null)`,
    })
    .from(tasks)
    .leftJoin(businesses, eq(businesses.id, tasks.businessId))
    .leftJoin(projects, eq(projects.id, tasks.projectId))
    .leftJoin(teamMembers, eq(teamMembers.id, tasks.assigneeId))
    .where(and(...conds))
    .orderBy(...order)
    .limit(filter.limit ?? 500);
  return rows.map((r) => ({
    ...r.task,
    businessName: r.businessName,
    businessColor: r.businessColor,
    businessSecondary: r.businessSecondary,
    businessLogo: r.businessLogo,
    businessSlug: r.businessSlug,
    projectName: r.projectName,
    assigneeName: r.assigneeName,
    subtaskCount: r.subtaskCount,
  }));
}

export async function countOpenTasks(tx: Tx, ownerId: string) {
  const [r] = await tx
    .select({ n: sql<number>`count(*)::int` })
    .from(tasks)
    .where(and(eq(tasks.ownerId, ownerId), isNull(tasks.deletedAt), notInArray(tasks.status, [...CLOSED]), ne(tasks.status, "inbox")));
  return r?.n ?? 0;
}
