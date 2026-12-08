/** Usage: npm run user:create -- --email you@x.com --name "Usama" --password "..." [--seed] [--tz Asia/Karachi] */
import { arg, scriptDb } from "./_db";
import { createUser } from "../src/lib/auth/core";
import { withUser } from "../src/db/client";
import { ensureUserDefaults, seedWorkspace } from "../src/lib/domain/seed";

async function main() {
  const email = arg("email"), name = arg("name"), password = arg("password");
  const tz = arg("tz") ?? "Asia/Karachi";
  if (!email || !name || !password) throw new Error('Required: --email --name --password');
  const db = scriptDb();
  const user = await createUser(db, { email, name, password, timezone: tz });
  await withUser(db, user.id, async (tx) => {
    if (process.argv.includes("--seed")) await seedWorkspace(tx, user.id, tz);
    else await ensureUserDefaults(tx, user.id, tz);
  });
  console.log(`Created ${user.email}${process.argv.includes("--seed") ? " with the founder workspace" : ""}.`);
  await db.$client.end();
}
main().catch((e) => { console.error(e instanceof Error ? e.message : e); process.exit(1); });
