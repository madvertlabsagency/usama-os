/** Usage: npm run user:reset-password -- --email you@x.com --password "new password" */
import { eq } from "drizzle-orm";
import { arg, scriptDb } from "./_db";
import { sessions, users } from "../src/db/schema";
import { hashPassword, PASSWORD_MIN_LENGTH } from "../src/lib/auth/password";
import { normalizeEmail } from "../src/lib/auth/core";

async function main() {
  const email = arg("email"), password = arg("password");
  if (!email || !password) throw new Error("Required: --email --password");
  if (password.length < PASSWORD_MIN_LENGTH) throw new Error(`Password must be at least ${PASSWORD_MIN_LENGTH} characters.`);
  const db = scriptDb();
  const [u] = await db.update(users).set({ passwordHash: await hashPassword(password) }).where(eq(users.email, normalizeEmail(email))).returning();
  if (!u) throw new Error(`No user ${email}`);
  await db.delete(sessions).where(eq(sessions.userId, u.id));
  console.log(`Password reset for ${u.email}; all sessions signed out.`);
  await db.$client.end();
}
main().catch((e) => { console.error(e instanceof Error ? e.message : e); process.exit(1); });
