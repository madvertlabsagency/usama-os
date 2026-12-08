"use server";
import { z } from "zod";
import { runAction } from "@/lib/action";
import { deleteEntity, saveEntity } from "@/lib/entities/server";
import { getDef } from "@/lib/entities/defs";
import { formToObject } from "@/lib/validation";

export async function saveEntityAction(key: string, id: string | null, input: FormData | Record<string, unknown>) {
  const def = getDef(key);
  const raw = input instanceof FormData ? formToObject(input) : input;
  return runAction(async ({ tx, user }) => {
    const res = await saveEntity(tx, user.id, def.key, id ? z.uuid().parse(id) : null, raw, { tz: user.timezone });
    return { id: res.row.id, reversibleId: res.reversibleId };
  }, { message: id ? "Saved" : `${def.singular[0].toUpperCase()}${def.singular.slice(1)} added` });
}

export async function deleteEntityAction(key: string, id: string) {
  const def = getDef(key);
  return runAction(async ({ tx, user }) => ({ reversibleId: await deleteEntity(tx, user.id, def.key, z.uuid().parse(id)) }), { message: "Deleted" });
}
