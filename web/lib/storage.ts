/*
  Private file storage.

  Files are never public. A download goes through /api/files/[id], which
  asks the database (as the signed-in user, under row-level security) whether
  that person may see the document, then redirects to a link that is signed
  with the server secret and expires after 60 seconds. Locally, files live
  under .data/storage; hosted, the same pattern maps to a private Supabase
  Storage bucket and createSignedUrl().
*/
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, join, normalize, sep } from "node:path";
import { authSecret, DATA_DIR } from "@/lib/server/env";
import { hmac, safeEqual } from "@/lib/auth/crypto";

const ROOT = join(DATA_DIR, "storage");
export const SIGNED_URL_SECONDS = 60;
export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;

const SAFE_PATH = /^[0-9a-f-]{36}\/(?:[0-9a-f-]{36}|family)\/[0-9a-f-]{36}\.(jpg|png|webp|pdf)$/;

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
};

/** Identify a file by its first bytes; the browser's claimed type is not trusted. */
export function sniff(bytes: Uint8Array): keyof typeof CONTENT_TYPES | null {
  const b = bytes;
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "jpg";
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return "png";
  if (b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45) return "webp";
  if (b[0] === 0x25 && b[1] === 0x50 && b[2] === 0x44 && b[3] === 0x46) return "pdf";
  return null;
}

export async function putFile(path: string, bytes: Uint8Array) {
  const full = resolve(path);
  await mkdir(dirname(full), { recursive: true });
  await writeFile(full, bytes);
}

export async function readStoredFile(path: string) {
  return readFile(resolve(path));
}

export async function removeFile(path: string) {
  await rm(resolve(path), { force: true });
}

const signature = (path: string, exp: number) => hmac(authSecret(), `file:${path}:${exp}`);

export function signedUrl(path: string, seconds = SIGNED_URL_SECONDS): string {
  const exp = Math.floor(Date.now() / 1000) + seconds;
  return `/api/storage/${path}?exp=${exp}&sig=${signature(path, exp)}`;
}

export function verifySignedUrl(path: string, exp: string | null, sig: string | null): "ok" | "expired" | "invalid" {
  if (!exp || !sig || !/^\d+$/.test(exp)) return "invalid";
  if (!safeEqual(signature(path, Number(exp)), sig)) return "invalid";
  if (Number(exp) < Math.floor(Date.now() / 1000)) return "expired";
  return "ok";
}
