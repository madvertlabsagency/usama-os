import "server-only";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { getDb } from "@/db";
import { validateSession, type SessionUser } from "./core";

export const SESSION_COOKIE = process.env.NODE_ENV === "production" ? "__Host-fos_session" : "fos_session";

export function sessionCookieOptions(expires: Date) {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    expires,
  };
}

/** Current user for this request (validated against the database, memoized per request). */
export const getCurrentUser = cache(async (): Promise<SessionUser | null> => {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const result = await validateSession(getDb(), token);
  if (!result) return null;
  if (result.renewedExpiresAt) {
    try {
      store.set(SESSION_COOKIE, token, sessionCookieOptions(result.renewedExpiresAt));
    } catch {
      // Cookies are read-only during Server Component render; renewal happens on the next action.
    }
  }
  return result.user;
});

export async function requireUser(): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}

export async function requestMeta() {
  const h = await headers();
  const ip = h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || null;
  return { ip, userAgent: h.get("user-agent") };
}
