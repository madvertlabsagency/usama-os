import { NextResponse, type NextRequest } from "next/server";

const COOKIE = process.env.NODE_ENV === "production" ? "__Host-fos_session" : "fos_session";
const PUBLIC = ["/login", "/setup", "/api/cron", "/api/calendar/feed", "/manifest.webmanifest", "/icon.svg", "/icon", "/apple-icon", "/offline", "/sw.js", "/icons"];

/**
 * Optimistic redirect only: real session validation happens server-side (requireUser).
 */
export function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;
  if (PUBLIC.some((p) => pathname === p || pathname.startsWith(p + "/"))) return NextResponse.next();
  if (!req.cookies.get(COOKIE)?.value) {
    if (pathname.startsWith("/api/")) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const url = req.nextUrl.clone();
    url.pathname = "/login";
    url.search = pathname === "/" ? "" : `?next=${encodeURIComponent(pathname + req.nextUrl.search)}`;
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|sw.js|.*\\.(?:png|jpg|svg|webp|ico|txt)$).*)"],
};
