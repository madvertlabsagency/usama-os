/** Seeds the founder workspace (businesses, WHYs, vision areas, suggested backlog) for an existing user.
 *  Usage: npm run db:seed -- --email you@x.com   (idempotent per business slug is NOT guaranteed — run once). */
import { eq } from "drizzle-orm";
import { arg, scriptDb } from "./_db";
import { users } from "../src/db/schema";
import { withUser } from "../src/db/client";
import { seedWorkspace } from "../src/lib/domain/seed";
import { normalizeEmail } from "../src/lib/auth/core";

async function main() {
  const email = arg("email");
  const db = scriptDb();
  if (!email) {
    console.log("No --email given. Create the first account at /setup (choose 'Load my businesses'), or run: npm run user:create -- --email ... --name ... --password ... --seed");
    await db.$client.end();
    return;
  }
  const [u] = await db.select().from(users).where(eq(users.email, normalizeEmail(email))).limit(1);
  if (!u) throw new Error(`No user ${email}`);
  await withUser(db, u.id, (tx) => seedWorkspace(tx, u.id, u.timezone));
  console.log(`Seeded workspace for ${u.email}.`);
  await db.$client.end();
}
main().catch((e) => { console.error(e instanceof Error ? e.message : e); process.exit(1); });
