"use server";
import { z } from "zod";
import { runAction, UserError } from "@/lib/action";
import { createTask, duplicateTask, getTask, softDeleteTask, updateTask } from "@/lib/domain/tasks";
import { undoReversible } from "@/lib/domain/reversible";
import { parseWhen } from "@/lib/parse/dates";
import { formToObject, taskCreateSchema, taskUpdateSchema } from "@/lib/validation";
import { addDays, startOfWeek } from "@/lib/dates";

export async function createTaskAction(input: FormData | Record<string, unknown>) {
  const raw = input instanceof FormData ? formToObject(input) : input;
  return runAction(
    async ({ tx, user, today }) => {
      const data = taskCreateSchema.parse(raw);
      // Natural-language due date ("kal", "next friday 3pm") when no explicit date was given.
      if (!data.dueDate && typeof raw.when === "string" && raw.when.trim()) {
        const w = parseWhen(raw.when, today);
        if (!w.date) throw new UserError(`Could not understand the date "${raw.when}".`);
        data.dueDate = w.date;
        data.dueTime = data.dueTime ?? w.time ?? null;
      }
      const t = await createTask(tx, user.id, data, { today, actor: "user" });
      return { id: t.id, title: t.title };
    },
    { message: "Task created" },
  );
}

export async function updateTaskAction(id: string, patch: Record<string, unknown>) {
  return runAction(
    async ({ tx, user, today }) => {
      const data = taskUpdateSchema.parse(patch);
      const res = await updateTask(tx, user.id, z.uuid().parse(id), data, { today, actor: "user" });
      return { reversibleId: res.reversibleId, spawnedId: res.spawned?.id ?? null, status: res.task.status };
    },
    { message: "Saved" },
  );
}

export async function toggleTaskAction(id: string, done: boolean) {
  return updateTaskAction(id, { status: done ? "completed" : "planned" });
}

export async function deleteTaskAction(id: string) {
  return runAction(async ({ tx, user }) => ({ reversibleId: await softDeleteTask(tx, user.id, z.uuid().parse(id)) }), { message: "Task deleted" });
}

export async function duplicateTaskAction(id: string) {
  return runAction(async ({ tx, user, today }) => {
    const t = await duplicateTask(tx, user.id, z.uuid().parse(id), today);
    return { id: t.id };
  }, { message: "Task duplicated" });
}

const bulkSchema = z.object({
  ids: z.array(z.uuid()).min(1).max(200),
  op: z.enum(["complete", "reopen", "delete", "move_today", "move_tomorrow", "move_next_week", "set_priority", "set_business", "set_status", "not_this_week"]),
  value: z.string().nullable().optional(),
});

/** Bulk changes run in one transaction and are undoable as a single action. */
export async function bulkTaskAction(input: z.input<typeof bulkSchema>) {
  return runAction(async ({ tx, user, today }) => {
    const { ids, op, value } = bulkSchema.parse(input);
    const reversibleIds: string[] = [];
    for (const id of ids) {
      const t = await getTask(tx, user.id, id);
      if (!t) continue;
      if (op === "delete") {
        reversibleIds.push(await softDeleteTask(tx, user.id, id));
        continue;
      }
      const patch: Record<string, unknown> = {};
      if (op === "complete") patch.status = "completed";
      if (op === "reopen") patch.status = "planned";
      if (op === "move_today") patch.dueDate = today;
      if (op === "move_tomorrow") patch.dueDate = addDays(today, 1);
      if (op === "move_next_week") patch.dueDate = addDays(startOfWeek(today, 1), 7);
      if (op === "set_priority") patch.priority = value;
      if (op === "set_business") patch.businessId = value || null;
      if (op === "set_status") patch.status = value;
      if (op === "not_this_week") patch.status = "backlog";
      const res = await updateTask(tx, user.id, id, taskUpdateSchema.parse(patch), { today, actor: "user" });
      if (res.reversibleId) reversibleIds.push(res.reversibleId);
    }
    return { count: ids.length, reversibleIds };
  }, { message: "Updated" });
}

export async function undoAction(reversibleIds: string[] | string) {
  const list = (Array.isArray(reversibleIds) ? reversibleIds : [reversibleIds]).filter(Boolean);
  return runAction(async ({ tx, user }) => {
    // Undo in reverse order of application.
    for (const id of [...list].reverse()) {
      const r = await undoReversible(tx, user.id, z.uuid().parse(id));
      if (!r.ok) throw new UserError(r.error ?? "Could not undo.");
    }
    return { undone: list.length };
  }, { message: "Undone" });
}

/** Read-only: data for the task editor sheet. */
export async function getTaskDetailAction(id: string) {
  const { and, asc, eq, isNull } = await import("drizzle-orm");
  const { projects, tasks, teamMembers, taskComments } = await import("@/db/schema");
  return runAction(
    async ({ tx, user }) => {
      const task = await getTask(tx, user.id, z.uuid().parse(id));
      if (!task) throw new UserError("This task no longer exists.");
      const [subtasks, projectList, members, comments] = await Promise.all([
        tx.select().from(tasks).where(and(eq(tasks.ownerId, user.id), eq(tasks.parentTaskId, task.id), isNull(tasks.deletedAt))).orderBy(asc(tasks.sortOrder), asc(tasks.createdAt)),
        task.businessId
          ? tx.select({ id: projects.id, name: projects.name }).from(projects).where(and(eq(projects.ownerId, user.id), eq(projects.businessId, task.businessId), isNull(projects.deletedAt))).orderBy(asc(projects.sortOrder))
          : Promise.resolve([]),
        tx.select({ id: teamMembers.id, name: teamMembers.name }).from(teamMembers).where(and(eq(teamMembers.ownerId, user.id), isNull(teamMembers.deletedAt))).orderBy(asc(teamMembers.name)),
        tx.select().from(taskComments).where(and(eq(taskComments.ownerId, user.id), eq(taskComments.taskId, task.id))).orderBy(asc(taskComments.createdAt)),
      ]);
      return { task, subtasks, projects: projectList, members, comments };
    },
    { revalidate: false },
  );
}

export async function addTaskCommentAction(taskId: string, body: string) {
  const { taskComments } = await import("@/db/schema");
  return runAction(async ({ tx, user }) => {
    const t = await getTask(tx, user.id, z.uuid().parse(taskId));
    if (!t) throw new UserError("Task not found.");
    const text = z.string().trim().min(1).max(5000).parse(body);
    await tx.insert(taskComments).values({ ownerId: user.id, taskId: t.id, body: text });
    return { taskId };
  }, { message: "Comment added" });
}
