import { and, eq } from "drizzle-orm";
import type { Tx } from "@/db/client";
import { UserError } from "@/lib/action";
import { ENTITY_TABLES, type EntityName } from "./registry";

/**
 * Foreign keys bypass RLS, so any id the user sends that references another record
 * must be checked to belong to the same owner before it is stored.
 */
export async function assertRefsOwnedSimple(tx: Tx, ownerId: string, refs: Partial<Record<EntityName, string | null | undefined>>) {
  for (const [kind, id] of Object.entries(refs) as [EntityName, string | null | undefined][]) {
    if (!id) continue;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const table = ENTITY_TABLES[kind] as any;
    const rows = await tx.select({ id: table.id }).from(table).where(and(eq(table.ownerId, ownerId), eq(table.id, id))).limit(1);
    if (!rows.length) throw new UserError(`That ${kind.replace(/_/g, " ")} was not found.`);
  }
}
