/*
  The pattern every server action follows: re-read the session, run as that
  person under row-level security in one transaction, then redirect back
  with a message. Side effects (files, email) happen only after the commit.
*/
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { Queryable } from "@/lib/db/withUser";
import { asUser } from "@/lib/db/server";
import { asSessionUser, requireFamilySession, requireStaff } from "@/lib/auth/session";
import type { Session } from "@/lib/auth/service";
import { friendly } from "@/lib/lesson";

export const UUID = /^[0-9a-f-]{36}$/i;
export const uuid = (v: FormDataEntryValue | null) => {
  const s = String(v ?? "");
  if (!UUID.test(s)) throw new Error("Something was missing from the form.");
  return s;
};
export const withMsg = (path: string, key: "ok" | "error", msg: string) => {
  const [base, hash] = path.split("#");
  return `${base}${base.includes("?") ? "&" : "?"}${key}=${encodeURIComponent(msg)}${hash ? `#${hash}` : ""}`;
};
/** Only paths inside the given area, never an outside address. */
export const safeBack = (v: FormDataEntryValue | null, area: "/portal" | "/admin", fallback: string) => {
  const s = String(v ?? "");
  return s.startsWith(area + "/") || s === area ? (/^[A-Za-z0-9/_?=&.#-]+$/.test(s) ? s : fallback) : fallback;
};

async function run(
  who: "family" | "staff", back: string, ok: string, fn: (q: Queryable, s: Session) => Promise<string | void>,
  afterCommit?: (s: Session) => Promise<void>,
): Promise<never> {
  const s = who === "staff" ? await requireStaff() : await requireFamilySession();
  let dest = back;
  try {
    const r = await asUser(asSessionUser(s), (q) => fn(q, s));
    if (r) dest = r;
    if (afterCommit) await afterCommit(s).catch((e) => console.error("after-commit step failed", e));
  } catch (e) {
    redirect(withMsg(back, "error", friendly(e)));
  }
  revalidatePath(who === "staff" ? "/admin" : "/portal", "layout");
  // An action may build its own message into the destination (counts, for example).
  redirect(!ok || /[?&]ok=/.test(dest) ? dest : withMsg(dest, "ok", ok));
}

export const runFamily = (back: string, ok: string, fn: (q: Queryable, s: Session) => Promise<string | void>, after?: (s: Session) => Promise<void>) =>
  run("family", back, ok, fn, after);
export const runStaff = (back: string, ok: string, fn: (q: Queryable, s: Session) => Promise<string | void>, after?: (s: Session) => Promise<void>) =>
  run("staff", back, ok, fn, after);
