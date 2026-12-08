import { sql } from "drizzle-orm";
import { getDb } from "@/db";
import { databaseUrl } from "@/db/url";
import { getCurrentUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

/** Signed-in diagnostics: where the server runs, where the database is, and round-trip time. No secrets. */
export async function GET() {
  if (!(await getCurrentUser())) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const db = getDb();
  const timings: number[] = [];
  for (let i = 0; i < 3; i++) {
    const t = performance.now();
    await db.execute(sql`select 1`);
    timings.push(Math.round(performance.now() - t));
  }
  let dbHost = "unknown";
  try {
    dbHost = new URL(databaseUrl() ?? "").hostname;
  } catch {}
  const supabaseRegion = /aws-\d+-([a-z]+-[a-z]+-\d)/.exec(dbHost)?.[1] ?? null;
  return Response.json({
    serverRegion: process.env.VERCEL_REGION ?? "local",
    databaseRegion: supabaseRegion ?? dbHost,
    dbRoundTripMs: timings,
    advice: timings[2] > 60 ? "Server and database are far apart: set the Vercel function region next to the database." : "Database latency is fine.",
  });
}
