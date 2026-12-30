/*
  Private file storage.

  Files are never public. A download goes through /api/files/[id], which
  asks the database (as the signed-in user, under row-level security) whether
  that person may see the document, then redirects to a link that is signed
  with the server secret and expires after 60 seconds.

  Locally, files live under .data/storage and /api/storage serves them.
  Hosted, they live in a private Supabase Storage bucket (default
  "family-files", see db/supabase/0001_storage.sql) that has no access
  policies at all: only the server's service role can reach it, and the
  redirect goes to a Supabase signed URL that also expires after 60 seconds.
*/
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, join, normalize, sep } from "node:path";
import { authSecret, DATA_DIR } from "@/lib/server/env";
import { hmac, safeEqual } from "@/lib/auth/crypto";
import { isHosted } from "@/lib/db/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { requireSupabase } from "@/lib/server/env";
import { officeKind } from "@/lib/office";

const bucket = () => supabaseAdmin().storage.from(requireSupabase().storageBucket);

const ROOT = join(DATA_DIR, "storage");
export const SIGNED_URL_SECONDS = 60;

// family/<child or "family">/<id>.<ext>, or library/<resource>/<id>.<ext> for coloring sheets and printables.
// site/<id>.jpg holds founder photos for the public website.
const SAFE_PATH = /^(?:[0-9a-f-]{36}\/(?:[0-9a-f-]{36}|family)|library\/[0-9a-f-]{36}|site)\/[0-9a-f-]{36}\.(jpg|png|webp|pdf|docx|xlsx|pptx)$/;

function resolve(path: string): string {
  if (!SAFE_PATH.test(path)) throw new Error("bad storage path");
  const full = normalize(join(ROOT, path));
  if (!full.startsWith(ROOT + sep)) throw new Error("bad storage path");
  return full;
}

export const CONTENT_TYPES: Record<string, string> = {
  jpg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  pdf: "application/pdf",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
};

/** Identify a file by its first bytes; the browser's claimed type is not trusted. */
export function sniff(bytes: Uint8Array): keyof typeof CONTENT_TYPES | null {
  const b = bytes;
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "jpg";
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return "png";
  if (b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45) return "webp";
  if (b[0] === 0x25 && b[1] === 0x50 && b[2] === 0x44 && b[3] === 0x46) return "pdf";
  if (b[0] === 0x50 && b[1] === 0x4b && b[2] === 0x03 && b[3] === 0x04) return officeKind(b);
  return null;
}

export async function putFile(path: string, bytes: Uint8Array) {
  if (isHosted()) {
    if (!SAFE_PATH.test(path)) throw new Error("bad storage path");
    const ext = path.split(".").pop()!;
    const { error } = await bucket().upload(path, bytes, { contentType: CONTENT_TYPES[ext], upsert: false });
    if (error) throw new Error(`Storage upload failed: ${error.message}`);
    return;
  }
  const full = resolve(path);
  await mkdir(dirname(full), { recursive: true });
  await writeFile(full, bytes);
}

/**
 * The stored bytes, for the app to stream after it has checked access under
 * row-level security. Hosted, the server downloads from the private bucket
 * with the service role, so no link that outlives the check ever leaves the
 * server.
 */
export async function readFileBytes(path: string): Promise<Uint8Array> {
  if (!SAFE_PATH.test(path)) throw new Error("bad storage path");
  if (isHosted()) {
    const { data, error } = await bucket().download(path);
    if (error || !data) throw new Error(`Storage download failed: ${error?.message ?? "no data"}`);
    return new Uint8Array(await data.arrayBuffer());
  }
  return new Uint8Array(await readFile(resolve(path)));
}

/** Send a stored file in pieces: hosts limit the size of a response sent whole, but not of a stream. */
export function fileStream(bytes: Uint8Array): ReadableStream<Uint8Array> {
  let at = 0;
  return new ReadableStream({
    pull(c) {
      if (at >= bytes.length) return c.close();
      c.enqueue(bytes.subarray(at, (at += 256 * 1024)));
    },
  });
}

/** Private-file response: no caching anywhere, no sniffing, no scripts. */
export function fileResponseHeaders(path: string, filename: string): Record<string, string> {
  const ext = path.split(".").pop() ?? "";
  const safeName = filename.replace(/[^\w.\- ]+/g, "_").slice(0, 100) || `file.${ext}`;
  return {
    "Content-Type": CONTENT_TYPES[ext] ?? "application/octet-stream",
    "Content-Disposition": `${/^(jpg|png|webp)$/.test(ext) ? "inline" : "attachment"}; filename="${safeName}"`,
    "Cache-Control": "private, no-store, max-age=0",
    "X-Content-Type-Options": "nosniff",
    "Content-Security-Policy": "default-src 'none'; img-src 'self'; sandbox",
    "Referrer-Policy": "no-referrer",
  };
}

/** Local only: hosted files are served by Supabase Storage through signed URLs. */
export async function readStoredFile(path: string) {
  if (isHosted()) throw new Error("readStoredFile is local only");
  return readFile(resolve(path));
}

export async function removeFile(path: string) {
  if (isHosted()) {
    const { error } = await bucket().remove([path]);
    if (error) throw new Error(`Storage delete failed: ${error.message}`);
    return;
  }
  await rm(resolve(path), { force: true });
}

const signature = (path: string, exp: number) => hmac(authSecret(), `file:${path}:${exp}`);

/** A link that works for 60 seconds. The caller must have checked access under RLS first. */
export async function signedUrl(path: string, seconds = SIGNED_URL_SECONDS): Promise<string> {
  if (isHosted()) {
    if (!SAFE_PATH.test(path)) throw new Error("bad storage path");
    const { data, error } = await bucket().createSignedUrl(path, seconds, !/\.(jpg|png|webp)$/.test(path) ? { download: true } : undefined);
    if (error || !data) throw new Error(`Could not sign the file link: ${error?.message ?? "no url"}`);
    return data.signedUrl;
  }
  const exp = Math.floor(Date.now() / 1000) + seconds;
  return `/api/storage/${path}?exp=${exp}&sig=${signature(path, exp)}`;
}

export function verifySignedUrl(path: string, exp: string | null, sig: string | null): "ok" | "expired" | "invalid" {
  if (!exp || !sig || !/^\d+$/.test(exp)) return "invalid";
  if (!safeEqual(signature(path, Number(exp)), sig)) return "invalid";
  if (Number(exp) < Math.floor(Date.now() / 1000)) return "expired";
  return "ok";
}
