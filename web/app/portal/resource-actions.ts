"use server";

/*
  Family portal: favorites, highlights, activity help, notifications,
  membership and support requests. Every action runs as the signed-in adult;
  the database decides what is allowed.
*/
import { randomUUID } from "node:crypto";
import { requireChildPermission } from "@/lib/db/withUser";
import { text } from "@/lib/lesson";
import { CONTENT_TYPES, MAX_UPLOAD_BYTES, putFile, removeFile, sniff } from "@/lib/storage";
import { notifyNewMessage } from "@/lib/comms";
import { KINDS } from "@/lib/notifications";
import { runFamily, safeBack, uuid } from "@/lib/server/run";

// ---------- Try Again (favorites) ----------
export async function toggleFavoriteAction(fd: FormData) {
  const id = uuid(fd.get("master_id"));
  const back = safeBack(fd.get("back"), "/portal", "/portal/favorites");
  const on = fd.get("on") === "1";
  await runFamily(back, on ? "Saved to Try Again." : "Removed from Try Again.", async (q) => {
    if (on) await q.query("insert into resource_favorites (master_id) values ($1) on conflict do nothing", [id]);
    else await q.query("delete from resource_favorites where master_id = $1 and user_id = auth.uid()", [id]);
  });
}

// ---------- My Child's Highlights ----------
export async function addHighlightAction(fd: FormData) {
  const child = uuid(fd.get("child_id"));
  const back = `/portal/children/${child}/highlights`;
  await runFamily(back, "Highlight saved.", async (q, s) => {
    const kind = String(fd.get("kind") ?? "");
    if (!["photo", "win", "quote"].includes(kind)) throw new Error("Choose a photo, a small win or a funny quote.");
    const audience = fd.get("audience") === "circle" ? "circle" : "team";
    const body = text(fd.get("body"), 1000);
    const item = String(fd.get("plan_item_id") ?? "");
    const fam = (await q.query<{ family_id: string }>("select family_id from children where id = $1", [child])).rows[0]?.family_id;
    if (!fam) throw new Error("Child not found.");
    let file: File | null = null;
    let kindExt: keyof typeof CONTENT_TYPES | null = null;
    let bytes: Uint8Array | null = null;
    if (kind === "photo") {
      await requireChildPermission(q, child, "upload_photos");
      const f = fd.get("photo");
      if (!(f instanceof File) || f.size === 0) throw new Error("Choose a photo.");
      if (f.size > MAX_UPLOAD_BYTES) throw new Error("Photos can be up to 5 MB.");
      bytes = new Uint8Array(await f.arrayBuffer());
      kindExt = sniff(bytes);
      if (!kindExt || kindExt === "pdf") throw new Error("Please choose a JPEG, PNG or WebP photo.");
      file = f;
    } else if (body.length < 2) {
      throw new Error(kind === "quote" ? "Write down what they said." : "Describe the small win.");
    }
    const h = (await q.query<{ id: string }>(
      `insert into highlights (child_id, family_id, author_id, kind, body, audience, plan_item_id, week_start)
       values ($1, $2, $3, $4, $5, $6, $7, date_trunc('week', current_date)::date) returning id`,
      [child, fam, s.userId, kind, body, audience, /^[0-9a-f-]{36}$/i.test(item) ? item : null])).rows[0].id;
    if (file && bytes && kindExt) {
      const doc = randomUUID();
      const path = `${fam}/${child}/${doc}.${kindExt}`;
      await q.query(
        `insert into documents (id, family_id, child_id, kind, storage_path, filename, content_type, uploaded_by, share_with_caregivers, highlight_id)
         values ($1, $2, $3, 'photo', $4, $5, $6, $7, $8, $9)`,
        [doc, fam, child, path, text(file.name, 120) || `photo.${kindExt}`, CONTENT_TYPES[kindExt], s.userId, audience === "circle", h]);
      // The row passed row-level security (permission and photo consent) before the file is written.
      await putFile(path, bytes);
    }
  });
}

export async function removeHighlightAction(fd: FormData) {
  const child = uuid(fd.get("child_id"));
  const id = uuid(fd.get("id"));
  let path: string | null = null;
  await runFamily(`/portal/children/${child}/highlights`, "Highlight removed.", async (q) => {
    path = (await q.query<{ p: string | null }>("select remove_highlight($1) p", [id])).rows[0].p;
  }, async () => { if (path) await removeFile(path); });
}

// ---------- Special Education Activity Support: private request ----------
export async function requestActivityHelpAction(fd: FormData) {
  const child = uuid(fd.get("child_id"));
  let threadId = "";
  await runFamily("/portal/resources/special-education", "Request sent. Bianca and Alex will reply privately in Messages.", async (q, s) => {
    const activity = text(fd.get("activity"), 200);
    const difficult = text(fd.get("difficult"), 2000);
    const helps = text(fd.get("helps"), 2000);
    if (activity.length < 2 || difficult.length < 2) throw new Error("Tell us which activity, and what feels difficult.");
    const fam = (await q.query<{ family_id: string }>("select family_id from children where id = $1", [child])).rows[0]?.family_id;
    if (!fam) throw new Error("Choose a child.");
    threadId = randomUUID();
    await q.query(
      "insert into message_threads (id, family_id, child_id, subject, created_by, audience, topic) values ($1, $2, $3, $4, $5, 'private', 'activity_help')",
      [threadId, fam, child, `Activity help: ${activity}`.slice(0, 120), s.userId]);
    await q.query("insert into messages (thread_id, author_id, body) values ($1, $2, $3)", [threadId, s.userId,
      [`Activity: ${activity}`, "", `What feels difficult: ${difficult}`, "", `What already helps: ${helps || "(not filled in)"}`].join("\n")]);
    return `/portal/messages/${threadId}`;
  }, (s) => notifyNewMessage(threadId, s.userId, s.displayName ?? "A family member"));
}

// ---------- Notifications ----------
export async function markNotificationsReadAction(fd: FormData) {
  const one = String(fd.get("id") ?? "");
  const go = safeBack(fd.get("href"), "/portal", "");
  await runFamily("/portal/notifications", one ? "Marked as read." : "All caught up.", async (q) => {
    await q.query("select mark_notifications_read($1)", [/^[0-9a-f-]{36}$/i.test(one) ? [one] : null]);
    if (go) return go;
  });
}

export async function savePreferencesAction(fd: FormData) {
  await runFamily("/portal/account#notifications", "Notification choices saved.", async (q, s) => {
    for (const kind of Object.keys(KINDS).filter((k) => KINDS[k].families)) {
      await q.query(
        `insert into notification_preferences (user_id, kind, in_app, email) values ($1, $2, $3, $4)
         on conflict (user_id, kind) do update set in_app = excluded.in_app, email = excluded.email, updated_at = now()`,
        [s.userId, kind, fd.get(`in_app_${kind}`) === "on", fd.get(`email_${kind}`) === "on"]);
    }
  });
}

// ---------- Membership ----------
export async function cancelMembershipAction(fd: FormData) {
  const fam = uuid(fd.get("family_id"));
  if (fd.get("confirm") !== "on") {
    await runFamily("/portal/account#membership", "", async () => { throw new Error("Tick the box to confirm you want to stop renewing."); });
  }
  await runFamily("/portal/account#membership", "Renewal stopped. Your membership continues until the end of this period, and your records stay available.", async (q) => {
    await q.query("select request_cancellation($1)", [fam]);
  });
}

export async function resumeMembershipAction(fd: FormData) {
  const fam = uuid(fd.get("family_id"));
  await runFamily("/portal/account#membership", "Renewal is back on.", async (q) => {
    await q.query("select withdraw_cancellation($1)", [fam]);
  });
}

// ---------- Technical support ----------
export async function supportRequestAction(fd: FormData) {
  await runFamily("/portal/support", "Thanks. Your request went to the technical team; you'll see their reply here.", async (q) => {
    const category = String(fd.get("category") ?? "");
    if (!["sign_in", "something_broken", "access", "question"].includes(category)) throw new Error("Choose what the problem is about.");
    const summary = text(fd.get("summary"), 200);
    if (summary.length < 5) throw new Error("Describe the problem in a few words.");
    await q.query("insert into support_requests (category, summary, details, page) values ($1, $2, $3, $4)",
      [category, summary, text(fd.get("details"), 3000), text(fd.get("page"), 200)]);
  });
}
