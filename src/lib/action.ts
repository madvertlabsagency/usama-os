import "server-only";
import { revalidatePath } from "next/cache";
import { unstable_rethrow } from "next/navigation";
import { z } from "zod";
import type { Tx } from "@/db";
import { userTx } from "@/lib/db";
import type { SessionUser } from "@/lib/auth/core";
import { todayISO, type ISODate } from "@/lib/dates";
import { zodError, type ActionResult } from "@/lib/validation";

export class UserError extends Error {}

/**
 * Runs a mutation for the signed-in user inside one RLS transaction.
 * Success is reported only after the transaction committed; errors are returned, never hidden.
 */
export async function runAction<T>(
  fn: (ctx: { tx: Tx; user: SessionUser; today: ISODate }) => Promise<T>,
  opts: { message?: string; revalidate?: boolean } = {},
): Promise<ActionResult<T>> {
  try {
    const data = await userTx((tx, user) => fn({ tx, user, today: todayISO(user.timezone) }));
    if (opts.revalidate !== false) revalidatePath("/", "layout");
    return { ok: true, data, message: opts.message };
  } catch (e) {
    unstable_rethrow(e);
    if (e instanceof z.ZodError) return zodError(e) as ActionResult<T>;
    if (e instanceof UserError) return { ok: false, error: e.message };
    console.error("[action]", e);
    const msg = e instanceof Error && /not found|owned/i.test(e.message) ? e.message : "Something went wrong — nothing was saved. Please try again.";
    return { ok: false, error: msg };
  }
}
