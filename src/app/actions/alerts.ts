"use server";
import { and, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import { intelligenceAlerts, notifications } from "@/db/schema";
import { runAction, UserError } from "@/lib/action";
import { logActivity } from "@/lib/domain/activity";
import { createTask, getTask, updateTask } from "@/lib/domain/tasks";
import { taskCreateSchema } from "@/lib/validation";

const uuid = z.uuid();

async function getAlert(tx: Parameters<Parameters<typeof runAction>[0]>[0]["tx"], ownerId: string, id: string) {
  const [a] = await tx.select().from(intelligenceAlerts).where(and(eq(intelligenceAlerts.ownerId, ownerId), eq(intelligenceAlerts.id, uuid.parse(id)))).limit(1);
  if (!a) throw new UserError("Alert not found.");
  return a;
}

/** Snooze, resolve or dismiss an alert. Snoozing never hides it permanently. */
export async function alertAction(id: string, op: "snooze" | "resolve" | "dismiss" | "reopen", days = 2) {
  return runAction(async ({ tx, user }) => {
    const a = await getAlert(tx, user.id, id);
    const d = z.number().int().min(1).max(30).parse(days);
    const patch =
      op === "snooze"
        ? { status: "snoozed", snoozedUntil: new Date(Date.now() + d * 86400000) }
        : op === "resolve"
          ? { status: "resolved", resolvedAt: new Date() }
          : op === "dismiss"
            ? { status: "dismissed", resolvedAt: new Date() }
            : { status: "open", snoozedUntil: null, resolvedAt: null };
    await tx.update(intelligenceAlerts).set({ ...patch, updatedAt: new Date() }).where(eq(intelligenceAlerts.id, a.id));
    await logActivity(tx, user.id, { businessId: a.businessId, entityType: "alert", entityId: a.id, action: `alert.${op}`, summary: `${op === "snooze" ? `Snoozed ${d} day(s)` : op === "resolve" ? "Resolved" : op === "dismiss" ? "Dismissed" : "Reopened"}: ${a.title}` });
    return { id: a.id };
  }, { message: op === "snooze" ? `Snoozed for ${days} day(s)` : op === "resolve" ? "Marked as handled" : op === "dismiss" ? "Dismissed" : "Reopened" });
}

/** Put the alert's suggested next action on today's list (existing task, or a new one). */
export async function scheduleAlertAction(id: string) {
  return runAction(async ({ tx, user, today }) => {
    const a = await getAlert(tx, user.id, id);
    const ctx = (a.context ?? {}) as { nextAction?: string; nextActionTaskId?: string | null; estimateMinutes?: number };
    let reversibleId: string | null = null;
    let taskId: string;
    if (ctx.nextActionTaskId && (await getTask(tx, user.id, ctx.nextActionTaskId))) {
      const res = await updateTask(tx, user.id, ctx.nextActionTaskId, { plannedFor: today, status: "planned" }, { today, actor: "user" });
      reversibleId = res.reversibleId;
      taskId = ctx.nextActionTaskId;
    } else {
      const t = await createTask(
        tx,
        user.id,
        taskCreateSchema.parse({ title: (ctx.nextAction ?? "Review status and choose the next step").slice(0, 300), businessId: a.businessId, plannedFor: today, estimateMinutes: ctx.estimateMinutes ?? 30, priority: "p1", source: "alert" }),
        { actor: "user", today },
      );
      taskId = t.id;
    }
    await tx.update(intelligenceAlerts).set({ status: "snoozed", snoozedUntil: new Date(Date.now() + 86400000), updatedAt: new Date() }).where(eq(intelligenceAlerts.id, a.id));
    return { taskId, reversibleId };
  }, { message: "Added to today's plan" });
}

export async function markNotificationsReadAction(id: string | null) {
  return runAction(async ({ tx, user }) => {
    const cond = id
      ? and(eq(notifications.ownerId, user.id), eq(notifications.id, uuid.parse(id)))
      : and(eq(notifications.ownerId, user.id), isNull(notifications.readAt));
    await tx.update(notifications).set({ readAt: new Date() }).where(cond);
    return { id };
  }, { message: id ? "Marked as read" : "All caught up" });
}
