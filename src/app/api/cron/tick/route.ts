import { getDb } from "@/db";
import { constantTimeEqual } from "@/lib/auth/password";
import { runCronTick } from "@/lib/domain/cron";

export const dynamic = "force-dynamic";

/** Called by Vercel Cron (Authorization: Bearer CRON_SECRET). */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  const auth = req.headers.get("authorization") ?? "";
  if (!secret || !constantTimeEqual(auth, `Bearer ${secret}`)) return new Response("Unauthorized", { status: 401 });
  const result = await runCronTick(getDb());
  return Response.json(result);
}
