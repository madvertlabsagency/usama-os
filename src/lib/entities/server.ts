import "server-only";
import { and, asc, desc, eq, inArray, isNull, type SQL } from "drizzle-orm";
import { z } from "zod";
import type { Tx } from "@/db/client";
import * as s from "@/db/schema";
import { UserError } from "@/lib/action";
import { zonedToInstant } from "@/lib/dates";
import { logActivity } from "@/lib/domain/activity";
import { ENTITY_TABLES, hasColumn } from "@/lib/domain/registry";
import { recordReversible, snapshot } from "@/lib/domain/reversible";
import { bool, optDate, optInt, optNumber, optText, optUuid, tags } from "@/lib/validation";
import { getDef, type EntityDef, type FieldDef, type RefKind } from "./defs";

type Row = Record<string, unknown> & { id: string };

const emptyToNull = (v: unknown) => (v === "" || v === undefined ? null : v);

function fieldSchema(f: FieldDef): z.ZodTypeAny {
  switch (f.type) {
    case "text":
    case "url":
      return f.required ? z.string().trim().min(1, `${f.label} is required`).max(f.max ?? 2000) : optText(f.max ?? 2000);
    case "textarea":
      return f.required ? z.string().trim().min(1, `${f.label} is required`).max(50000) : optText(50000);
    case "date":
      return f.required ? z.string().regex(/^\d{4}-\d{2}-\d{2}$/, `${f.label} is required`) : optDate;
    case "datetime":
      return f.required
        ? z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/, `${f.label} is required`)
        : z.preprocess(emptyToNull, z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/).nullable());
    case "number":
      return f.required ? z.coerce.number().finite() : optNumber;
    case "int":
      return optInt;
    case "percent":
      return z.preprocess((v) => (v === "" || v == null ? 0 : Number(v)), z.number().int().min(0).max(100));
    case "rating":
      return z.preprocess((v) => (v === "" || v == null ? 3 : Number(v)), z.number().int().min(1).max(5));
    case "select": {
      const values = (f.options ?? []).map((o) => o[0]).filter(Boolean) as [string, ...string[]];
      const e = z.enum(values);
      if (f.default !== undefined && f.default !== "") return z.preprocess((v) => (v === "" || v == null ? f.default : v), e);
      return z.preprocess(emptyToNull, e.nullable());
    }
    case "boolean":
      return bool;
    case "tags":
      return tags;
    case "ref":
      return f.required ? z.uuid(`${f.label} is required`) : optUuid;
    case "refs":
      return z.preprocess((v) => (Array.isArray(v) ? v : v ? [v] : []), z.array(z.uuid()).max(50));
  }
}

export function buildSchema(def: EntityDef) {
  const shape: Record<string, z.ZodTypeAny> = {};
  for (const f of def.fields) shape[f.name] = fieldSchema(f);
  return z.object(shape);
}

const REF_TABLE: Record<RefKind, { table: any; label: string }> = {
  business: { table: s.businesses, label: "name" },
  course: { table: s.courses, label: "title" },
  member: { table: s.teamMembers, label: "name" },
  goal: { table: s.goals, label: "title" },
  project: { table: s.projects, label: "name" },
  sop: { table: s.sops, label: "title" },
  category: { table: s.financialCategories, label: "name" },
  kpi: { table: s.kpis, label: "name" },
};

/** Foreign keys are checked without RLS, so verify every referenced id belongs to the user. */
async function assertRefsOwned(tx: Tx, ownerId: string, def: EntityDef, data: Record<string, unknown>) {
  for (const f of def.fields) {
    if ((f.type !== "ref" && f.type !== "refs") || !f.ref) continue;
    const ids = (f.type === "refs" ? (data[f.name] as string[]) : [data[f.name] as string | null]).filter(Boolean) as string[];
    if (!ids.length) continue;
    const { table } = REF_TABLE[f.ref];
    const rows = await tx.select({ id: table.id }).from(table).where(and(eq(table.ownerId, ownerId), inArray(table.id, ids)));
    if (rows.length !== new Set(ids).size) throw new UserError(`${f.label}: not found.`);
  }
}

export type RefOptions = Partial<Record<RefKind, { id: string; name: string; businessId?: string | null }[]>>;

export async function loadRefOptions(tx: Tx, ownerId: string, kinds: RefKind[]): Promise<RefOptions> {
  const out: RefOptions = {};
  for (const k of new Set(kinds)) {
    const { table, label } = REF_TABLE[k];
    const conds: SQL[] = [eq(table.ownerId, ownerId)];
    if ("deletedAt" in table) conds.push(isNull(table.deletedAt));
    if (k === "business") conds.push(isNull(s.businesses.archivedAt));
    const sel: Record<string, unknown> = { id: table.id, name: table[label] };
    if ("businessId" in table) sel.businessId = table.businessId;
    const order = "sortOrder" in table ? [asc(table.sortOrder), asc(table[label])] : [asc(table[label])];
    out[k] = (await tx
      .select(sel as any)
      .from(table)
      .where(and(...conds))
      .orderBy(...order)) as { id: string; name: string; businessId?: string | null }[];
  }
  return out;
}

export function refKindsOf(def: EntityDef): RefKind[] {
  return def.fields.filter((f) => f.ref).map((f) => f.ref!) as RefKind[];
}

export async function listEntity(tx: Tx, ownerId: string, key: string, opts: { businessId?: string | null; where?: Record<string, unknown>; limit?: number } = {}): Promise<Row[]> {
  const def = getDef(key);
  const table = ENTITY_TABLES[def.table] as any;
  const conds: SQL[] = [eq(table.ownerId, ownerId)];
  if (hasColumn(def.table, "deletedAt")) conds.push(isNull(table.deletedAt));
  for (const [k, v] of Object.entries({ ...(def.fixed ?? {}), ...(opts.where ?? {}) })) conds.push(eq(table[k], v));
  if (opts.businessId && hasColumn(def.table, "businessId")) conds.push(eq(table.businessId, opts.businessId));
  const order = (def.order ?? [{ field: "createdAt", dir: "desc" as const }])
    .filter((o) => o.field in table)
    .map((o) => (o.dir === "asc" ? asc(table[o.field]) : desc(table[o.field])));
  return (await tx
    .select()
    .from(table)
    .where(and(...conds))
    .orderBy(...order)
    .limit(opts.limit ?? 1000)) as Row[];
}

function toDb(def: EntityDef, data: Record<string, unknown>, tz: string) {
  const out: Record<string, unknown> = { ...data };
  for (const f of def.fields) {
    const v = out[f.name];
    if (f.type === "datetime" && typeof v === "string") out[f.name] = zonedToInstant(v.slice(0, 10), v.slice(11, 16), tz);
    if ((f.name === "amount" || f.name === "exchangeRate") && typeof v === "number") out[f.name] = String(v);
  }
  return out;
}

export async function getEntity(tx: Tx, ownerId: string, key: string, id: string) {
  const def = getDef(key);
  const table = ENTITY_TABLES[def.table] as any;
  const conds: SQL[] = [eq(table.ownerId, ownerId), eq(table.id, id)];
  if (hasColumn(def.table, "deletedAt")) conds.push(isNull(table.deletedAt));
  const [row] = await tx.select().from(table).where(and(...conds)).limit(1);
  return (row as Row | undefined) ?? null;
}

export async function saveEntity(tx: Tx, ownerId: string, key: string, id: string | null, raw: Record<string, unknown>, opts: { tz: string; actor?: "user" | "ai" }) {
  const def = getDef(key);
  const table = ENTITY_TABLES[def.table] as any;
  const data = buildSchema(def).parse(raw) as Record<string, unknown>;
  await assertRefsOwned(tx, ownerId, def, data);
  const values = { ...toDb(def, data, opts.tz), ...(def.fixed ?? {}) };
  const actor = opts.actor ?? "user";
  const before = id ? await getEntity(tx, ownerId, key, id) : null;
  if (id && !before) throw new UserError(`This ${def.singular} no longer exists.`);

  const extra = derivedValues(def, before, values);
  let after: Row;
  if (before) {
    if ("updatedAt" in table) extra.updatedAt = new Date();
    [after] = (await tx
      .update(table)
      .set({ ...values, ...extra })
      .where(and(eq(table.ownerId, ownerId), eq(table.id, before.id)))
      .returning()) as Row[];
  } else {
    [after] = (await tx
      .insert(table)
      .values({ ...values, ...extra, ownerId })
      .returning()) as Row[];
  }
  await afterSave(tx, ownerId, def, before, after, actor);
  const reversibleId = await recordReversible(tx, ownerId, {
    source: actor,
    label: `${before ? "Edit" : "Create"} ${def.singular}: ${String(after[def.titleField] ?? "").slice(0, 80)}`,
    operations: [
      before
        ? { entity: def.table, id: after.id, op: "update", before: snapshot(before, { ...values, ...extra }), after: snapshot(after, { ...values, ...extra }) }
        : { entity: def.table, id: after.id, op: "create" },
    ],
  });
  return { row: after, reversibleId };
}

/** Timestamps that follow status changes (achievedAt, completedAt, version…). */
function derivedValues(def: EntityDef, before: Row | null, v: Record<string, unknown>) {
  const extra: Record<string, unknown> = {};
  if (def.key === "goal" || def.key === "milestone") {
    if (v.status === "achieved" && before?.status !== "achieved") extra.achievedAt = new Date();
    if (v.status !== "achieved" && before?.status === "achieved") extra.achievedAt = null;
  }
  if (def.key === "milestone" && v.status === "achieved") extra.progress = 100;
  if (def.key === "project") {
    if (v.status === "completed" && before?.status !== "completed") extra.completedAt = new Date();
    if (v.status !== "completed" && before?.status === "completed") extra.completedAt = null;
  }
  if (def.key === "sop" && before) extra.version = Number(before.version ?? 1) + 1;
  if (def.key === "reminder" && before && String(before.remindAt) !== String(v.remindAt)) extra.status = "pending";
  if (def.key === "journal" && !v.entryDate) extra.entryDate = new Date().toISOString().slice(0, 10);
  return extra;
}

async function afterSave(tx: Tx, ownerId: string, def: EntityDef, before: Row | null, after: Row, actor: "user" | "ai") {
  const title = String(after[def.titleField] ?? "");
  const businessId = (after.businessId as string | null | undefined) ?? null;
  const base = { businessId, entityType: def.table, entityId: after.id, actor } as const;

  if (def.key === "sop" && before) {
    await tx.insert(s.sopVersions).values({ ownerId, sopId: after.id, version: Number(before.version ?? 1), snapshot: before, changeNote: null });
  }
  if (def.key === "decision" && after.status === "decided" && before?.status !== "decided") {
    return logActivity(tx, ownerId, { ...base, action: "decision.recorded", summary: `Decision: ${title}` });
  }
  if (def.key === "goal" || def.key === "milestone") {
    const kind = def.key;
    if (after.status === "achieved" && before?.status !== "achieved") {
      return logActivity(tx, ownerId, { ...base, action: `${kind}.achieved`, summary: `${kind === "goal" ? "Goal" : "Milestone"} achieved: ${title}` });
    }
    const progKey = kind === "goal" ? "manualProgress" : "progress";
    const prevProgress = Number(before?.[progKey] ?? 0);
    const prevValue = Number(before?.currentValue ?? 0);
    if (before && (Number(after[progKey] ?? 0) > prevProgress || (kind === "goal" && Number(after.currentValue ?? 0) > prevValue))) {
      return logActivity(tx, ownerId, { ...base, action: `${kind}.progressed`, summary: `Progress on ${kind}: ${title}` });
    }
  }
  if (def.key === "project" && after.status === "completed" && before?.status !== "completed") {
    return logActivity(tx, ownerId, { ...base, action: "project.completed", summary: `Project completed: ${title}` });
  }
  return logActivity(tx, ownerId, { ...base, action: `${def.table}.${before ? "updated" : "created"}`, summary: `${before ? "Updated" : "Added"} ${def.singular}: ${title}`.slice(0, 300) });
}

export async function deleteEntity(tx: Tx, ownerId: string, key: string, id: string, actor: "user" | "ai" = "user") {
  const def = getDef(key);
  const table = ENTITY_TABLES[def.table] as any;
  const row = await getEntity(tx, ownerId, key, id);
  if (!row) throw new UserError(`This ${def.singular} no longer exists.`);
  if (hasColumn(def.table, "deletedAt")) {
    await tx.update(table).set({ deletedAt: new Date() }).where(and(eq(table.ownerId, ownerId), eq(table.id, id)));
  } else {
    await tx.delete(table).where(and(eq(table.ownerId, ownerId), eq(table.id, id)));
  }
  await logActivity(tx, ownerId, {
    businessId: (row.businessId as string | null) ?? null,
    entityType: def.table,
    entityId: id,
    action: `${def.table}.deleted`,
    summary: `Deleted ${def.singular}: ${String(row[def.titleField] ?? "")}`.slice(0, 300),
    actor,
  });
  return recordReversible(tx, ownerId, {
    source: actor,
    label: `Delete ${def.singular}`,
    operations: [{ entity: def.table, id, op: "delete", before: hasColumn(def.table, "deletedAt") ? null : row }],
  });
}
