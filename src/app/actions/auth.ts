"use server";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getDb, withUser } from "@/db";
import { SESSION_COOKIE, getCurrentUser, requestMeta, sessionCookieOptions } from "@/lib/auth";
import { changePassword, countUsers, createSession, createUser, deleteAllSessions, deleteSession, login } from "@/lib/auth/core";
import { PASSWORD_MIN_LENGTH, constantTimeEqual } from "@/lib/auth/password";
import { ensureUserDefaults, seedWorkspace } from "@/lib/domain/seed";
import { DEFAULT_TZ } from "@/lib/dates";

export type AuthState = { error?: string; ok?: boolean } | undefined;

function safeNext(next: unknown) {
  return typeof next === "string" && next.startsWith("/") && !next.startsWith("//") ? next : "/";
}

export async function loginAction(_: AuthState, fd: FormData): Promise<AuthState> {
  const email = String(fd.get("email") ?? "");
  const password = String(fd.get("password") ?? "");
  if (!email || !password) return { error: "Enter your email and password." };
  const db = getDb();
  const meta = await requestMeta();
  const res = await login(db, email, password, meta);
  if (!res.ok) {
    return { error: res.error === "rate_limited" ? "Too many attempts. Please wait 15 minutes and try again." : "Email or password is incorrect." };
  }
  (await cookies()).set(SESSION_COOKIE, res.token, sessionCookieOptions(res.expiresAt));
  redirect(safeNext(fd.get("next")));
}

const setupSchema = z.object({
  name: z.string().trim().min(1, "Enter your name").max(120),
  email: z.email("Enter a valid email"),
  password: z.string().min(PASSWORD_MIN_LENGTH, `Use at least ${PASSWORD_MIN_LENGTH} characters`).max(200),
  timezone: z.string().min(1).max(64).default(DEFAULT_TZ),
  seed: z.preprocess((v) => v === "on" || v === "true", z.boolean()),
  token: z.string().optional(),
});

export async function setupAction(_: AuthState, fd: FormData): Promise<AuthState> {
  const db = getDb();
  if ((await countUsers(db)) > 0) redirect("/login");
  const parsed = setupSchema.safeParse(Object.fromEntries(fd));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the form." };
  const input = parsed.data;
  const required = process.env.SETUP_TOKEN;
  if (process.env.NODE_ENV === "production" && !required) {
    return { error: "SETUP_TOKEN is not configured on the server. Set it, redeploy, then create your account." };
  }
  if (required && !constantTimeEqual(input.token ?? "", required)) return { error: "Setup token is incorrect." };
  let tz = input.timezone;
  try {
    new Intl.DateTimeFormat("en", { timeZone: tz });
  } catch {
    tz = DEFAULT_TZ;
  }
  const user = await createUser(db, { email: input.email, name: input.name, password: input.password, timezone: tz });
  await withUser(db, user.id, async (tx) => {
    if (input.seed) await seedWorkspace(tx, user.id, tz);
    else await ensureUserDefaults(tx, user.id, tz);
  });
  const session = await createSession(db, user.id, await requestMeta());
  (await cookies()).set(SESSION_COOKIE, session.token, sessionCookieOptions(session.expiresAt));
  redirect("/onboarding");
}

export async function logoutAction() {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (token) await deleteSession(getDb(), token);
  store.delete(SESSION_COOKIE);
  redirect("/login");
}

export async function changePasswordAction(_: AuthState, fd: FormData): Promise<AuthState> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const current = String(fd.get("current") ?? "");
  const next = String(fd.get("next") ?? "");
  if (next.length < PASSWORD_MIN_LENGTH) return { error: `Use at least ${PASSWORD_MIN_LENGTH} characters.` };
  if (next !== String(fd.get("confirm") ?? "")) return { error: "The new passwords do not match." };
  const res = await changePassword(getDb(), user.id, current, next);
  if (!res.ok) return { error: res.error };
  return { ok: true };
}

export async function signOutEverywhereAction() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  await deleteAllSessions(getDb(), user.id);
  (await cookies()).delete(SESSION_COOKIE);
  redirect("/login");
}
