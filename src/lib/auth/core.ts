/**
 * Framework-independent auth primitives (used by Next.js code, scripts and tests).
 * Sessions: random 256-bit token in an httpOnly cookie; only its SHA-256 hash is stored.
 */
import { and, count, eq, gt, lt } from "drizzle-orm";
import type { Db } from "@/db/client";
import { authAttempts, sessions, users } from "@/db/schema";
import { generateToken, hashPassword, sha256, verifyPassword, PASSWORD_MIN_LENGTH } from "./password";

export const SESSION_TTL_DAYS = 30;
export const SESSION_RENEW_AFTER_DAYS = 15;
export const MAX_FAILED_ATTEMPTS = 5;
export const ATTEMPT_WINDOW_MINUTES = 15;

export type SessionUser = { id: string; email: string; name: string; timezone: string };

export function normalizeEmail(email: string) {
  return email.trim().toLowerCase();
}

export async function countUsers(db: Db): Promise<number> {
  const [row] = await db.select({ n: count() }).from(users);
  return Number(row?.n ?? 0);
}

export async function createUser(db: Db, input: { email: string; name: string; password: string; timezone?: string }) {
  if (input.password.length < PASSWORD_MIN_LENGTH) {
    throw new Error(`Password must be at least ${PASSWORD_MIN_LENGTH} characters.`);
  }
  const passwordHash = await hashPassword(input.password);
  const [user] = await db
    .insert(users)
    .values({
      email: normalizeEmail(input.email),
      name: input.name.trim(),
      passwordHash,
      timezone: input.timezone ?? "Asia/Karachi",
    })
    .returning({ id: users.id, email: users.email, name: users.name, timezone: users.timezone });
  return user;
}

export async function isRateLimited(db: Db, email: string, ip: string | null): Promise<boolean> {
  const since = new Date(Date.now() - ATTEMPT_WINDOW_MINUTES * 60_000);
  const [byEmail] = await db
    .select({ n: count() })
    .from(authAttempts)
    .where(and(eq(authAttempts.email, normalizeEmail(email)), eq(authAttempts.success, false), gt(authAttempts.createdAt, since)));
  if (Number(byEmail?.n ?? 0) >= MAX_FAILED_ATTEMPTS) return true;
  if (ip) {
    const [byIp] = await db
      .select({ n: count() })
      .from(authAttempts)
      .where(and(eq(authAttempts.ip, ip), eq(authAttempts.success, false), gt(authAttempts.createdAt, since)));
    if (Number(byIp?.n ?? 0) >= MAX_FAILED_ATTEMPTS * 4) return true;
  }
  return false;
}

export type LoginResult =
  | { ok: true; user: SessionUser; token: string; expiresAt: Date }
  | { ok: false; error: "invalid" | "rate_limited" };

export async function login(
  db: Db,
  email: string,
  password: string,
  meta: { ip: string | null; userAgent: string | null },
): Promise<LoginResult> {
  const normalized = normalizeEmail(email);
  if (await isRateLimited(db, normalized, meta.ip)) return { ok: false, error: "rate_limited" };
  const [user] = await db.select().from(users).where(eq(users.email, normalized)).limit(1);
  // Always run a hash comparison to keep timing similar for unknown emails.
  const valid = user
    ? await verifyPassword(password, user.passwordHash)
    : await verifyPassword(password, "scrypt$16384$8$1$AAAAAAAAAAAAAAAAAAAAAA$AAAA");
  await db.insert(authAttempts).values({ email: normalized, ip: meta.ip, success: Boolean(user && valid) });
  if (!user || !valid) return { ok: false, error: "invalid" };
  const { token, expiresAt } = await createSession(db, user.id, meta);
  await db.update(users).set({ lastLoginAt: new Date() }).where(eq(users.id, user.id));
  return {
    ok: true,
    user: { id: user.id, email: user.email, name: user.name, timezone: user.timezone },
    token,
    expiresAt,
  };
}

export async function createSession(db: Db, userId: string, meta: { ip: string | null; userAgent: string | null }) {
  const token = generateToken();
  const expiresAt = new Date(Date.now() + SESSION_TTL_DAYS * 86400_000);
  await db.insert(sessions).values({
    userId,
    tokenHash: sha256(token),
    expiresAt,
    ip: meta.ip,
    userAgent: meta.userAgent?.slice(0, 300) ?? null,
  });
  return { token, expiresAt };
}

/** Returns the user for a valid token; renews long-lived sessions (sliding expiry). */
export async function validateSession(
  db: Db,
  token: string | undefined | null,
): Promise<{ user: SessionUser; renewedExpiresAt: Date | null } | null> {
  if (!token || token.length < 20 || token.length > 100) return null;
  const tokenHash = sha256(token);
  const [row] = await db
    .select({
      sessionId: sessions.id,
      expiresAt: sessions.expiresAt,
      id: users.id,
      email: users.email,
      name: users.name,
      timezone: users.timezone,
    })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .where(eq(sessions.tokenHash, tokenHash))
    .limit(1);
  if (!row) return null;
  if (row.expiresAt.getTime() <= Date.now()) {
    await db.delete(sessions).where(eq(sessions.id, row.sessionId));
    return null;
  }
  let renewedExpiresAt: Date | null = null;
  const remainingDays = (row.expiresAt.getTime() - Date.now()) / 86400_000;
  if (remainingDays < SESSION_TTL_DAYS - SESSION_RENEW_AFTER_DAYS) {
    renewedExpiresAt = new Date(Date.now() + SESSION_TTL_DAYS * 86400_000);
    await db.update(sessions).set({ expiresAt: renewedExpiresAt, lastSeenAt: new Date() }).where(eq(sessions.id, row.sessionId));
  }
  return { user: { id: row.id, email: row.email, name: row.name, timezone: row.timezone }, renewedExpiresAt };
}

export async function deleteSession(db: Db, token: string) {
  await db.delete(sessions).where(eq(sessions.tokenHash, sha256(token)));
}

export async function deleteAllSessions(db: Db, userId: string) {
  await db.delete(sessions).where(eq(sessions.userId, userId));
}

export async function purgeExpiredSessions(db: Db) {
  await db.delete(sessions).where(lt(sessions.expiresAt, new Date()));
  await db.delete(authAttempts).where(lt(authAttempts.createdAt, new Date(Date.now() - 7 * 86400_000)));
}

export async function changePassword(db: Db, userId: string, current: string, next: string) {
  const [user] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
  if (!user || !(await verifyPassword(current, user.passwordHash))) return { ok: false as const, error: "Current password is incorrect." };
  if (next.length < PASSWORD_MIN_LENGTH) return { ok: false as const, error: `Use at least ${PASSWORD_MIN_LENGTH} characters.` };
  await db.update(users).set({ passwordHash: await hashPassword(next) }).where(eq(users.id, userId));
  return { ok: true as const };
}
