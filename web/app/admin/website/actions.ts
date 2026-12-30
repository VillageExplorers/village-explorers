"use server";

/*
  Website management. Every action re-reads the session, checks the content
  against lib/site/sections.ts, and runs as that person: the database refuses
  anyone who isn't an owner or admin signed in with their authenticator.
*/
import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { draftMode } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { asSessionUser, requireStaff } from "@/lib/auth/session";
import { asUser } from "@/lib/db/server";
import { friendly } from "@/lib/lesson";
import { runStaff, uuid } from "@/lib/server/run";
import { cleanJpeg, PHOTO_HEIGHT, PHOTO_WIDTH } from "@/lib/site/jpeg";
import { defaultContent, isSection, SECTIONS, validate, type Errors } from "@/lib/site/sections";
import { putFile } from "@/lib/storage";

export type EditorState = { ok?: string; error?: string; errors?: Errors; rev: number; status?: "draft" | "live"; at: number };

async function requireWebsiteEditor() {
  const s = await requireStaff();
  if (!(s.staffRole === "owner" || s.staffRole === "admin")) notFound();
  return s;
}

const section = (fd: FormData) => {
  const key = String(fd.get("section") ?? "");
  if (!isSection(key)) throw new Error("Unknown section.");
  return key;
};

/** Save as draft, save and preview, or save and publish. Problems come back to the editor with nothing lost. */
export async function saveSectionAction(prev: EditorState, fd: FormData): Promise<EditorState> {
  const s = await requireWebsiteEditor();
  const key = section(fd);
  const intent = String(fd.get("intent") ?? "save");
  let rev = Number(fd.get("rev"));
  let input: unknown;
  try { input = JSON.parse(String(fd.get("content") ?? "")); } catch { return { ...prev, error: "Something was missing from the form. Reload the page and try again.", at: Date.now() }; }
  const { value, errors } = validate(key, input);
  const n = Object.keys(errors).length;
  if (n) return { rev, errors, error: `${n === 1 ? "One field needs" : `${n} fields need`} a change before this can be saved.`, at: Date.now() };

  try {
    rev = await asUser(asSessionUser(s), async (q) => {
      // Photos must be ones uploaded here (row-level security hides everything else).
      for (const [, id] of JSON.stringify(value).matchAll(/"image:([0-9a-f-]{36})"/g)) {
        if (!(await q.query("select 1 from site_images where id = $1", [id])).rows.length) throw new Error("That photo is no longer available. Upload it again.");
      }
      return (await q.query<{ rev: number }>("select save_site_draft($1, $2::jsonb, $3) rev", [key, JSON.stringify(value), rev])).rows[0].rev;
    });
  } catch (e) {
    return { ...prev, rev, errors: undefined, ok: undefined, error: friendly(e), at: Date.now() };
  }

  if (intent === "preview") {
    (await draftMode()).enable();
    redirect(SECTIONS[key].preview);
  }
  if (intent === "publish") {
    // The draft is already saved, so a refusal here loses nothing.
    try {
      await asUser(asSessionUser(s), (q) => q.query("select publish_site_section($1, $2)", [key, rev]));
      rev += 1;
    } catch (e) {
      revalidatePath("/admin/website", "layout");
      return { rev, error: friendly(e), status: "draft", at: Date.now() };
    }
    revalidatePath("/", "layout");
    return { rev, ok: "Published. Visitors see it now.", status: "live", at: Date.now() };
  }
  revalidatePath("/admin/website", "layout");
  return { rev, ok: "Draft saved. Visitors don't see it until you publish.", status: "draft", at: Date.now() };
}

export async function discardDraftAction(fd: FormData) {
  await requireWebsiteEditor();
  const key = section(fd);
  await runStaff(`/admin/website/${key}`, "Draft discarded. The website hasn't changed.", async (q) => {
    await q.query("select discard_site_draft($1, $2)", [key, Number(fd.get("rev"))]);
  });
}

/** Bring back an earlier version, or the original wording, as a draft to check before publishing. */
export async function restoreVersionAction(fd: FormData) {
  await requireWebsiteEditor();
  const key = section(fd);
  await runStaff(`/admin/website/${key}`, "Earlier version loaded as a draft. Check it, then publish.", async (q) => {
    let content: unknown = defaultContent(key);
    if (fd.get("revision") !== "original") {
      const old = (await q.query<{ content: unknown }>("select content from site_revisions where id = $1 and section = $2", [uuid(fd.get("revision")), key])).rows[0];
      if (!old) throw new Error("That version could not be found.");
      const { value, errors } = validate(key, old.content);
      if (Object.keys(errors).length) throw new Error("That version no longer fits this section..");
      content = value;
    }
    await q.query("select save_site_draft($1, $2::jsonb, $3)", [key, JSON.stringify(content), Number(fd.get("rev"))]);
  });
}

export async function uploadPhotoAction(fd: FormData): Promise<{ photo?: string; error?: string }> {
  const s = await requireWebsiteEditor();
  try {
    if (fd.get("confirm") !== "yes") throw new Error("Confirm who is in the photo first.");
    const f = fd.get("file");
    if (!(f instanceof File) || !f.size) throw new Error("Choose a photo.");
    if (f.size > 4 * 1024 * 1024) throw new Error("That photo couldn't be prepared. Try another one."); // the editor already made it small
    const img = cleanJpeg(new Uint8Array(await f.arrayBuffer()));
    if (!img || img.width !== PHOTO_WIDTH || img.height !== PHOTO_HEIGHT) throw new Error("That photo couldn't be prepared. Try another one.");
    const id = randomUUID();
    const path = `site/${id}.jpg`;
    await asUser(asSessionUser(s), async (q) => {
      await q.query("insert into site_images (id, storage_path) values ($1, $2)", [id, path]);
      await putFile(path, img.bytes);
    });
    return { photo: `image:${id}` };
  } catch (e) {
    return { error: friendly(e) };
  }
}

export async function startPreviewAction() {
  await requireWebsiteEditor();
  (await draftMode()).enable();
  redirect("/");
}

export async function stopPreviewAction() {
  (await draftMode()).disable(); // first, so it also ends for someone whose sign-in has run out
  await requireWebsiteEditor();
  redirect("/admin/website");
}
