import { eq } from "drizzle-orm";
import { getDb, withUser } from "@/db";
import { users } from "@/db/schema";
import { buildCalendarFeed } from "@/lib/domain/calendar-feed";

export const dynamic = "force-dynamic";

/**
 * Private calendar subscription (Google Calendar / Apple Calendar "subscribe by URL").
 * Calendar apps cannot sign in, so the unguessable token in the URL is the credential;
 * the token lookup is the only query outside RLS, then everything runs as that user.
 */
export async function GET(req: Request, { params }: { params: Promise<{ file: string }> }) {
  const { file } = await params;
  const token = file.replace(/\.ics$/, "");
  if (!/^[A-Za-z0-9_-]{32,128}$/.test(token)) return new Response("Not found", { status: 404 });
  const db = getDb();
  const [u] = await db
    .select({ id: users.id, timezone: users.timezone, includeConfidential: users.calendarIncludeConfidential })
    .from(users)
    .where(eq(users.calendarFeedToken, token))
    .limit(1);
  if (!u) return new Response("Not found", { status: 404 });
  const origin = process.env.APP_URL || new URL(req.url).origin;
  const body = await withUser(db, u.id, (tx) => buildCalendarFeed(tx, u.id, { tz: u.timezone, includeConfidential: u.includeConfidential, baseUrl: origin }));
  return new Response(body, {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": 'inline; filename="founder-os.ics"',
      "Cache-Control": "private, max-age=300",
      "X-Robots-Tag": "noindex",
    },
  });
}
