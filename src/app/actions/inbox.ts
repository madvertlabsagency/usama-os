"use server";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { inboxEntries } from "@/db/schema";
import { runAction, UserError } from "@/lib/action";
import { createTask } from "@/lib/domain/tasks";
import { recordReversible, type Operation } from "@/lib/domain/reversible";
import { saveEntity } from "@/lib/entities/server";
import { optDate, optTime, optUuid, taskCreateSchema } from "@/lib/validation";

export async function captureInboxAction(content: string, source = "quick") {
  return runAction(async ({ tx, user }) => {
    const text = z.string().trim().min(1, "Write something first").max(20000).parse(content);
    const [row] = await tx.insert(inboxEntries).values({ ownerId: user.id, content: text, source: source.slice(0, 30) }).returning({ id: inboxEntries.id });
    return { id: row.id };
  }, { message: "Captured to Inbox" });
}

export async function discardInboxAction(id: string) {
  return runAction(async ({ tx, user }) => {
    await tx
      .update(inboxEntries)
      .set({ status: "discarded", processedAt: new Date() })
      .where(and(eq(inboxEntries.ownerId, user.id), eq(inboxEntries.id, z.uuid().parse(id))));
    return { id };
  }, { message: "Discarded" });
}

const itemSchema = z.object({
  kind: z.enum(["task", "idea", "decision", "note"]),
  title: z.string().trim().min(1, "Every item needs a title").max(300),
  text: z.string().max(5000).optional(),
  businessId: optUuid,
  dueDate: optDate,
  dueTime: optTime,
  priority: z.enum(["p0", "p1", "p2", "p3"]).default("p2"),
  status: z.enum(["backlog", "planned", "waiting", "completed"]).default("backlog"),
});

const processSchema = z.object({
  entryId: z.uuid().nullable().optional(),
  raw: z.string().max(20000),
  items: z.array(itemSchema).min(1, "Choose at least one item to save").max(100),
});

/**
 * Turns reviewed brain-dump items into real records in one transaction.
 * Nothing is saved until the founder has reviewed the preview; all of it can be undone.
 */
export async function processDumpAction(input: z.input<typeof processSchema>) {
  return runAction(async ({ tx, user, today }) => {
    const data = processSchema.parse(input);
    const ops: Operation[] = [];
    const counts = { task: 0, idea: 0, decision: 0, note: 0 };
    for (const it of data.items) {
      if (it.kind === "task") {
        const t = await createTask(
          tx,
          user.id,
          taskCreateSchema.parse({
            title: it.title,
            description: it.text && it.text !== it.title ? it.text : null,
            businessId: it.businessId,
            dueDate: it.dueDate,
            dueTime: it.dueTime,
            priority: it.priority,
            status: it.status,
            source: "brain_dump",
          }),
          { actor: "user", today, recordUndo: false },
        );
        ops.push({ entity: "task", id: t.id, op: "create" });
      } else {
        const raw: Record<string, unknown> =
          it.kind === "idea"
            ? { title: it.title, description: it.text ?? null, businessId: it.businessId }
            : it.kind === "decision"
              ? { title: it.title, decision: it.text ?? it.title, businessId: it.businessId, decidedOn: today, status: "decided" }
              : { title: it.title, body: it.text ?? null, businessId: it.businessId };
        const { row } = (await saveEntity(tx, user.id, it.kind, null, raw, { tz: user.timezone, actor: "user" })) as { row: { id: string } };
        ops.push({ entity: it.kind, id: row.id, op: "create" });
      }
      counts[it.kind]++;
    }
    let entryId = data.entryId ?? null;
    if (entryId) {
      const res = await tx
        .update(inboxEntries)
        .set({ status: "processed", processedType: "brain_dump", processedAt: new Date() })
        .where(and(eq(inboxEntries.ownerId, user.id), eq(inboxEntries.id, entryId)))
        .returning({ id: inboxEntries.id });
      if (!res.length) throw new UserError("That inbox item no longer exists.");
    } else if (data.raw.trim()) {
      const [row] = await tx
        .insert(inboxEntries)
        .values({ ownerId: user.id, content: data.raw.trim(), source: "brain_dump", status: "processed", processedType: "brain_dump", processedAt: new Date() })
        .returning({ id: inboxEntries.id });
      entryId = row.id;
    }
    const parts = Object.entries(counts)
      .filter(([, n]) => n)
      .map(([k, n]) => `${n} ${k}${n === 1 ? "" : "s"}`);
    const reversibleId = await recordReversible(tx, user.id, { source: "user", label: `Brain dump: ${parts.join(", ")}`, operations: ops });
    return { counts, reversibleId, summary: parts.join(", ") };
  }, { message: "Saved" });
}
