/**
 * Day 6: image storage on Cloudinary (free plan, no card).
 * Day 7: also documents (PDF/DOCX/TXT) as "raw" files, plus signed download links.
 *
 * WHY not store the logo in MongoDB? Images are big; a database is for small
 * structured data, and the free cluster has 512 MB. Cloudinary stores the
 * file, resizes it, and serves it from a CDN (fast everywhere). We keep only
 * its URL in MongoDB.
 *
 * WHY no Cloudinary SDK? One HTTPS call each is all we need, and doing it by
 * hand shows how a SIGNED upload works:
 *   signature = SHA-1( "param1=value1&param2=value2…" (sorted A→Z) + API_SECRET )
 * Cloudinary computes the same thing; if it matches, the request really came
 * from someone who knows the secret. The secret itself is never sent.
 */
import { createHash } from "node:crypto";
import { env } from "../config/env.js";
import { AppError } from "../lib/errors.js";

function config() {
  const { CLOUDINARY_CLOUD_NAME: cloud, CLOUDINARY_API_KEY: key, CLOUDINARY_API_SECRET: secret } = env;
  if (!cloud || !key || !secret) throw new AppError(503, "storage_not_configured", "File uploads are not configured on this server");
  return { cloud, key, secret };
}

export const isStorageConfigured = () => !!(env.CLOUDINARY_CLOUD_NAME && env.CLOUDINARY_API_KEY && env.CLOUDINARY_API_SECRET);

function sign(params: Record<string, string>, secret: string): string {
  const toSign = Object.keys(params)
    .sort()
    .map((k) => `${k}=${params[k]}`)
    .join("&");
  return createHash("sha1").update(toSign + secret).digest("hex");
}

/**
 * Cloudinary has three "resource types": image (resized, served as images),
 * video, and raw (any other file, stored as-is). Documents are raw.
 */
export type ResourceType = "image" | "raw";

async function call(resource: ResourceType, path: string, params: Record<string, string>, file?: Blob) {
  const { cloud, key, secret } = config();
  const signed = { ...params, timestamp: String(Math.floor(Date.now() / 1000)) };
  const form = new FormData();
  for (const [k, v] of Object.entries(signed)) form.append(k, v);
  form.append("api_key", key);
  form.append("signature", sign(signed, secret));
  if (file) form.append("file", file);

  const res = await fetch(`https://api.cloudinary.com/v1_1/${cloud}/${resource}/${path}`, { method: "POST", body: form });
  const data = (await res.json().catch(() => ({}))) as { secure_url?: string; public_id?: string; error?: { message?: string } };
  if (!res.ok) {
    // Log the provider's reason for us; the client gets a generic 502.
    console.error("[cloudinary]", res.status, data.error?.message);
    throw new AppError(502, "storage_error", "The file storage service failed. Please try again.");
  }
  return data;
}

/**
 * Upload (or replace) an image at a fixed public ID, e.g. "wakeel/<businessId>/logo".
 * Cloudinary shrinks it to fit 512×512 on the way in, so a 2 MB phone photo
 * becomes a small logo.
 */
export async function uploadImage(bytes: Buffer, mimeType: string, publicId: string): Promise<{ url: string; publicId: string }> {
  const data = await call(
    "image",
    "upload",
    { public_id: publicId, overwrite: "true", invalidate: "true", transformation: "c_limit,h_512,w_512" },
    new Blob([new Uint8Array(bytes)], { type: mimeType }),
  );
  return { url: data.secure_url!, publicId: data.public_id! };
}

export async function deleteImage(publicId: string): Promise<void> {
  await deleteFile(publicId, "image");
}

export async function deleteFile(publicId: string, resource: ResourceType): Promise<void> {
  await call(resource, "destroy", { public_id: publicId, invalidate: "true" });
}

/**
 * Day 7: store a document as-is ("raw"). For raw files the public ID keeps the
 * extension (e.g. wakeel/<businessId>/docs/<docId>.pdf).
 */
export async function uploadRaw(bytes: Buffer, mimeType: string, publicId: string): Promise<{ publicId: string }> {
  const data = await call("raw", "upload", { public_id: publicId, overwrite: "true" }, new Blob([new Uint8Array(bytes)], { type: mimeType }));
  return { publicId: data.public_id! };
}

/**
 * A download link that works for 5 minutes only. It goes through Cloudinary's
 * API (signed with our secret), not the public CDN URL, so the files are not
 * publicly guessable and free accounts' "PDF delivery" restriction doesn't apply.
 */
export function signedDownloadUrl(publicId: string, resource: ResourceType): string {
  const { cloud, key, secret } = config();
  const params = { public_id: publicId, type: "upload", timestamp: String(Math.floor(Date.now() / 1000)), expires_at: String(Math.floor(Date.now() / 1000) + 300), attachment: "true" };
  const qs = new URLSearchParams({ ...params, api_key: key, signature: sign(params, secret) });
  return `https://api.cloudinary.com/v1_1/${cloud}/${resource}/download?${qs}`;
}

/**
 * Trust the file's BYTES, not its name or the Content-Type header (both are
 * easy to fake). PNG, JPEG and WebP each start with a known "magic number".
 * SVG is refused on purpose: it can contain JavaScript.
 */
export function detectImageType(bytes: Buffer): "image/png" | "image/jpeg" | "image/webp" | null {
  if (bytes.length > 8 && bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png";
  if (bytes.length > 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (bytes.length > 12 && bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP") return "image/webp";
  return null;
}
