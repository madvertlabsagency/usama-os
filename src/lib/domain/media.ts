import { and, eq } from "drizzle-orm";
import type { Tx } from "@/db/client";
import { businesses, mediaAssets } from "@/db/schema";
import { sha256Bytes } from "@/lib/auth/password";

export const MEDIA_MAX_BYTES = 2 * 1024 * 1024;

/** Accept only raster formats, verified by magic bytes (SVG is refused: it can carry scripts). */
export function sniffImageType(buf: Uint8Array): string | null {
  if (buf.length >= 8 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return "image/png";
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "image/jpeg";
  if (buf.length >= 12 && String.fromCharCode(...buf.slice(0, 4)) === "RIFF" && String.fromCharCode(...buf.slice(8, 12)) === "WEBP") return "image/webp";
  if (buf.length >= 6 && String.fromCharCode(...buf.slice(0, 6)).startsWith("GIF8")) return "image/gif";
  return null;
}

export type MediaResult = { ok: true; id: string } | { ok: false; error: string };

export async function storeImage(tx: Tx, ownerId: string, bytes: Uint8Array, fileName: string | null, kind = "logo"): Promise<MediaResult> {
  if (bytes.byteLength === 0) return { ok: false, error: "The file is empty." };
  if (bytes.byteLength > MEDIA_MAX_BYTES) return { ok: false, error: "Images must be 2 MB or smaller." };
  const mime = sniffImageType(bytes);
  if (!mime) return { ok: false, error: "Use a PNG, JPG, WebP or GIF image." };
  const [row] = await tx
    .insert(mediaAssets)
    .values({ ownerId, kind, fileName, mimeType: mime, byteSize: bytes.byteLength, sha256: sha256Bytes(bytes), data: Buffer.from(bytes) })
    .returning({ id: mediaAssets.id });
  return { ok: true, id: row.id };
}

export async function getMedia(tx: Tx, ownerId: string, id: string) {
  const [row] = await tx
    .select()
    .from(mediaAssets)
    .where(and(eq(mediaAssets.ownerId, ownerId), eq(mediaAssets.id, id)))
    .limit(1);
  return row ?? null;
}

/** Attach an uploaded image as a business's logo mark or wordmark; deletes the replaced asset. */
export async function setBusinessLogo(tx: Tx, ownerId: string, businessId: string, slot: "logo" | "wordmark", assetId: string | null) {
  const [biz] = await tx
    .select({ logo: businesses.logoAssetId, wordmark: businesses.wordmarkAssetId })
    .from(businesses)
    .where(and(eq(businesses.ownerId, ownerId), eq(businesses.id, businessId)))
    .limit(1);
  if (!biz) throw new Error("Business not found");
  const previous = slot === "logo" ? biz.logo : biz.wordmark;
  await tx
    .update(businesses)
    .set(slot === "logo" ? { logoAssetId: assetId, updatedAt: new Date() } : { wordmarkAssetId: assetId, updatedAt: new Date() })
    .where(and(eq(businesses.ownerId, ownerId), eq(businesses.id, businessId)));
  if (previous && previous !== assetId) {
    await tx.delete(mediaAssets).where(and(eq(mediaAssets.ownerId, ownerId), eq(mediaAssets.id, previous)));
  }
}
