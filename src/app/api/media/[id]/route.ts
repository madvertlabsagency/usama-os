import { getCurrentUser } from "@/lib/auth";
import { getDb, withUser } from "@/db";
import { getMedia } from "@/lib/domain/media";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Private media: only the owner can fetch it. Content is immutable per id. */
export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const user = await getCurrentUser();
  if (!user) return new Response("Unauthorized", { status: 401 });
  if (!UUID.test(id)) return new Response("Not found", { status: 404 });
  const asset = await withUser(getDb(), user.id, (tx) => getMedia(tx, user.id, id));
  if (!asset) return new Response("Not found", { status: 404 });
  const etag = `"${asset.sha256}"`;
  const headers = {
    "Content-Type": asset.mimeType,
    "Cache-Control": "private, max-age=31536000, immutable",
    ETag: etag,
    "X-Content-Type-Options": "nosniff",
    "Content-Security-Policy": "default-src 'none'; sandbox",
  };
  if (req.headers.get("if-none-match") === etag) return new Response(null, { status: 304, headers });
  return new Response(new Uint8Array(asset.data), { headers });
}
