"use server";

/*
  Family inquiry from the public website.

  Stored through one narrow database function (submit_inquiry) that only the
  server can call, and read only by owners and admins. Spam protection: a
  hidden field people never fill in, a minimum time on the page (signed, so
  it can't be faked, and usable once), per-address limits, and an hourly
  ceiling in the database that a forged address can't get around. Inquiries
  full of links are flagged for the team. Ages only, never a child's name.
*/
import { headers } from "next/headers";
import { serviceDb } from "@/lib/db/server";
import { hmac, safeEqual } from "@/lib/auth/crypto";
import { authSecret } from "@/lib/server/env";
import { inquiriesOpen } from "@/lib/inquiry";
import { clientAddress } from "@/lib/server/clientAddress";

export type InquiryState = { ok?: boolean; error?: string; fields?: Partial<Record<"name" | "email" | "ages" | "consent", string>> } | undefined;

const AGES = ["0–6 months", "6–12 months", "1–2", "2–3", "4–5"];
const TIMES = ["A few minutes most days", "A couple of longer sessions", "Mostly weekends", "It changes every week"];

async function allow(bucket: string, key: string, limit: number, windowSec: number) {
  const q = await serviceDb();
  const { rows } = await q.query<{ n: number }>(
    "select count(*)::int n from ve_auth.rate_events where bucket = $1 and key = $2 and at > now() - make_interval(secs => $3)",
    [bucket, key, windowSec]);
  if (rows[0].n >= limit) return false;
  await q.query("insert into ve_auth.rate_events (bucket, key) values ($1, $2)", [bucket, key]);
  return true;
}

export async function submitInquiryAction(_prev: InquiryState, fd: FormData): Promise<InquiryState> {
  if (!inquiriesOpen()) return { error: "Sign-ups aren't open yet. Nothing you typed has been stored." };
  const name = String(fd.get("name") ?? "").trim().slice(0, 120);
  const email = String(fd.get("email") ?? "").trim().toLowerCase().slice(0, 254);
  const ages = fd.getAll("ages").map(String).filter((a) => AGES.includes(a));
  const time = String(fd.get("time") ?? "");
  const hopes = String(fd.get("hopes") ?? "").trim().slice(0, 3000);
  const heard = String(fd.get("heard") ?? "").trim().slice(0, 200);

  const fields: NonNullable<InquiryState>["fields"] = {};
  if (name.length < 2) fields.name = "Please tell us your first name.";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fields.email = "That email doesn't look complete. Check for a missing @ or dot.";
  if (!ages.length) fields.ages = "Choose at least one age.";
  if (fd.get("consent") !== "on") fields.consent = "Please agree so we can reply to you.";
  if (Object.keys(fields).length) return { fields };

  // Bots: the hidden "website" field is filled, or the form came back too fast. Pretend it worked.
  const [t, sig] = String(fd.get("stamp") ?? "").split(".");
  const stampOk = t && sig && safeEqual(hmac(authSecret(), `inquiry:${t}`), sig) && Date.now() - Number(t) > 3000 && Date.now() - Number(t) < 86_400_000;
  if (String(fd.get("website") ?? "") || !stampOk) return { ok: true };
  // Each page load's stamp works once, so a captured form can't be replayed.
  if (!(await allow("inquiry_stamp", `${t}.${sig}`, 1, 86_400))) return { ok: true };

  const h = await headers();
  const ip = clientAddress(h);
  // Per-address limits only when the address can be trusted; otherwise every
  // visitor would share one bucket and block each other.
  if ((ip !== "direct" && !(await allow("inquiry_ip", ip, 5, 3600))) || !(await allow("inquiry_email", email, 2, 86_400))) {
    return { error: "We've already received a few inquiries from you today. We'll be in touch soon." };
  }
  try {
    const q = await serviceDb();
    await q.query("select submit_inquiry($1, $2, $3, $4, $5, $6, true)", [
      name, email, `Ages: ${ages.join(", ")}`, TIMES.includes(time) ? time : "", hopes, heard,
    ]);
  } catch (e) {
    if (/too many inquiries/.test(String((e as Error)?.message))) {
      return { error: "We couldn't save your inquiry just now because the site is unusually busy. Please try again later today. Nothing you typed has been stored." };
    }
    return { error: "Something went wrong saving your inquiry. Please try again in a moment." };
  }
  return { ok: true };
}
