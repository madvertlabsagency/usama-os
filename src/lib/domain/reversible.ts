/** Reversible change records — powers "Undo" for AI and user actions. */
import { and, eq, inArray } from "drizzle-orm";
import type { Tx } from "@/db/client";
import { reversibleActions } from "@/db/schema";
import { ENTITY_TABLES, hasColumn, type EntityName } from "./registry";

export type Operation = {
  entity: EntityName;
  id: string;
  op: "create" | "update" | "delete";
  before?: Record<string, unknown> | null;
  after?: Record<string, unknown> | null;
};

export async function recordReversible(tx: Tx, ownerId: string, args: { source: "user" | "ai" | "system"; label: string; operations: Operation[] }) {
  const [row] = await tx
    .insert(reversibleActions)
    .values({ ownerId, source: args.source, label: args.label, operations: args.operations })
    .returning({ id: reversibleActions.id });
  return row.id;
}

const DATE_KEYS = new Set(["completedAt", "achievedAt", "deletedAt", "archivedAt", "statusUpdatedAt", "resolvedAt", "updatedAt", "createdAt", "approvedAt"]);

function revive(values: Record<string, unknown>) {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(values)) {
    if (k === "id" || k === "ownerId" || k === "createdAt" || k === "updatedAt") continue;
    out[k] = DATE_KEYS.has(k) && typeof v === "string" ? new Date(v) : v;
  }
  return out;
}

export async function undoReversible(tx: Tx, ownerId: string, actionId: string): Promise<{ ok: boolean; error?: string }> {
  const [action] = await tx
    .select()
    .from(reversibleActions)
    .where(and(eq(reversibleActions.id, actionId), eq(reversibleActions.ownerId, ownerId)))
    .limit(1);
  if (!action) return { ok: false, error: "Nothing to undo." };
  if (action.undoneAt) return { ok: false, error: "Already undone." };
  const ops = [...(action.operations as Operation[])].reverse();
  for (const op of ops) {
    const table = ENTITY_TABLES[op.entity] as any;
    if (!table) continue;
    const where = and(eq(table.id, op.id), eq(table.ownerId, ownerId));
    if (op.op === "update" && op.before) {
      await tx.update(table).set(revive(op.before)).where(where);
    } else if (op.op === "create") {
      if (hasColumn(op.entity, "deletedAt")) await tx.update(table).set({ deletedAt: new Date() }).where(where);
      else await tx.delete(table).where(where);
    } else if (op.op === "delete") {
      if (hasColumn(op.entity, "deletedAt")) await tx.update(table).set({ deletedAt: null }).where(where);
      else if (op.before) await tx.insert(table).values({ ...revive(op.before), id: op.id, ownerId }).onConflictDoNothing();
    }
  }
  await tx.update(reversibleActions).set({ undoneAt: new Date() }).where(eq(reversibleActions.id, actionId));
  return { ok: true };
}

/** Pick only the keys present in `patch` from `row` — the "before" snapshot for an update. */
export function snapshot(row: Record<string, unknown>, patch: Record<string, unknown>) {
  const out: Record<string, unknown> = {};
  for (const k of Object.keys(patch)) out[k] = row[k] ?? null;
  return out;
}

export { inArray };
