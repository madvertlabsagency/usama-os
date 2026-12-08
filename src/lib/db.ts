import "server-only";
import { getDb, withUser, type Tx } from "@/db";
import { requireUser } from "@/lib/auth";
import type { SessionUser } from "@/lib/auth/core";

/** Run `fn` for the signed-in user with RLS enforced. Redirects to /login if signed out. */
export async function userTx<T>(fn: (tx: Tx, user: SessionUser) => Promise<T>): Promise<T> {
  const user = await requireUser();
  return withUser(getDb(), user.id, (tx) => fn(tx, user));
}
