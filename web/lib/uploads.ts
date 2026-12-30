/*
  Turns the files on a submitted form into bytes the server has checked.

  Normally the browser has already sent each file in parts (FileField and
  /api/uploads) and the form carries only the upload's id. Without JavaScript
  the form carries the file itself, and that works too for small files.

  Reading an upload also deletes it, inside the caller's transaction: if the
  save fails, the upload is still there and the person can simply try again.
*/
import type { Queryable } from "@/lib/db/withUser";
import { CONTENT_TYPES, putFile, removeFile, sniff } from "@/lib/storage";
import { DOCUMENT_TYPES, MAX_FILE_MB, MAX_FILES, MAX_PHOTO_MB, PHOTO_TYPES, refuseFile } from "@/lib/uploadRules";
import { text } from "@/lib/lesson";

const UUID = /^[0-9a-f-]{36}$/i;

export type Uploaded = { bytes: Uint8Array; name: string; ext: string; type: string };

async function readUpload(q: Queryable, id: string): Promise<{ name: string; bytes: Uint8Array }> {
  const u = (await q.query<{ filename: string; size: number }>("select filename, size from upload_sessions where id = $1", [id])).rows[0];
  if (!u) throw new Error("That upload has expired. Please choose the file again.");
  const parts = (await q.query<{ bytes: Uint8Array }>("select bytes from upload_parts where upload_id = $1 order by n", [id])).rows;
  const bytes = new Uint8Array(u.size);
  let at = 0;
  for (const p of parts) { if (at + p.bytes.length <= u.size) bytes.set(p.bytes, at); at += p.bytes.length; }
  if (at !== u.size) throw new Error(`"${u.filename}" didn't finish uploading. Please try again.`);
  await q.query("delete from upload_sessions where id = $1", [id]);
  return { name: u.filename, bytes };
}

/** Every file chosen in this field, checked by its contents. Empty when none was chosen. */
export async function takeUploads(q: Queryable, fd: FormData, field: string, kind: "document" | "photo" = "document"): Promise<Uploaded[]> {
  const ids = fd.getAll(`upload:${field}`).map(String).filter((v) => UUID.test(v));
  const raw = fd.getAll(field).filter((f): f is File => f instanceof File && f.size > 0);
  if (ids.length + raw.length > MAX_FILES) throw new Error(`Add up to ${MAX_FILES} files at a time.`);
  const files: { name: string; bytes: Uint8Array }[] = [];
  for (const id of ids) files.push(await readUpload(q, id));
  for (const f of raw) files.push({ name: f.name, bytes: new Uint8Array(await f.arrayBuffer()) });
  return files.map(({ name, bytes }) => {
    const [types, max] = kind === "photo" ? [PHOTO_TYPES, MAX_PHOTO_MB] : [DOCUMENT_TYPES, MAX_FILE_MB];
    const no = refuseFile(name, bytes.length, types, max);
    if (no) throw new Error(`"${name}": ${no}`);
    const ext = sniff(bytes);
    if (!ext || (kind === "photo" && !types.includes(`.${ext}`))) throw new Error(`"${name}" isn't the kind of file its name says, or it's damaged. Open it to check, then save a new copy.`);
    return { bytes, name: text(name, 120), ext, type: CONTENT_TYPES[ext] };
  });
}

export async function takeUpload(q: Queryable, fd: FormData, field: string, kind: "document" | "photo" = "document") {
  return (await takeUploads(q, fd, field, kind))[0] ?? null;
}

/** Store files whose rows are already accepted. If one fails, the others are removed, so nothing is left behind. */
export async function storeFiles(files: { path: string; bytes: Uint8Array }[]) {
  const done: string[] = [];
  try {
    for (const f of files) { await putFile(f.path, f.bytes); done.push(f.path); }
  } catch (e) {
    for (const p of done) await removeFile(p).catch(() => {});
    console.error("storing files failed", e);
    throw new Error("The file couldn't be stored just now. Nothing was lost; please try again.");
  }
}
