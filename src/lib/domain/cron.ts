import type { Db } from "@/db/client";
import { withUser } from "@/db/client";
import { users } from "@/db/schema";
import { maybeRunScan } from "./dashboard";
import { purgeExpiredSessions } from "@/lib/auth/core";

/** Runs the intelligence scan for every user (each inside their own RLS-scoped transaction). */
export async function runCronTick(db: Db, now = new Date()) {
  const all = await db.select({ id: users.id, timezone: users.timezone }).from(users);
  const results: { userId: string; ok: boolean; error?: string }[] = [];
  for (const u of all) {
    try {
      await withUser(db, u.id, (tx) => maybeRunScan(tx, u.id, u.timezone, now, 0.9));
      results.push({ userId: u.id, ok: true });
    } catch (e) {
      results.push({ userId: u.id, ok: false, error: e instanceof Error ? e.message : String(e) });
    }
  }
  await purgeExpiredSessions(db);
  return { users: all.length, failed: results.filter((r) => !r.ok).length };
}
