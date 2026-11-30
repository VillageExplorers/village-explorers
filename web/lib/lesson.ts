/* Lesson content: a master's body with an adaptation's changes laid over it. */

export type LessonBody = {
  goal?: string;
  materials?: string[];
  steps?: string[];
  ask?: string;
  tip?: string;
};

export type Lesson = LessonBody & {
  title: string;
  kind: string;
  theme: string | null;
  minutes: number | null;
  ageMin: number;
  ageMax: number;
  versionLabel: string | null;
  personal: boolean;
  personalNote: string | null;
};

export function mergeLesson(
  master: { title: string; kind: string; theme: string | null; minutes: number | null; age_min: number; age_max: number; body: LessonBody },
  adaptation: { label: string; changes: LessonBody; child_id?: string | null } | null,
  personalNote: string | null = null,
): Lesson {
  const b = master.body ?? {};
  const c = adaptation?.changes ?? {};
  const pick = <T,>(x: T | undefined, y: T | undefined) => (x !== undefined && !(Array.isArray(x) && x.length === 0) && x !== "" ? x : y);
  return {
    title: master.title,
    kind: master.kind,
    theme: master.theme,
    minutes: master.minutes,
    ageMin: master.age_min,
    ageMax: master.age_max,
    goal: pick(c.goal, b.goal),
    materials: pick(c.materials, b.materials) ?? [],
    steps: pick(c.steps, b.steps) ?? [],
    ask: pick(c.ask, b.ask),
    tip: pick(c.tip, b.tip),
    versionLabel: adaptation?.label ?? null,
    personal: Boolean(adaptation?.child_id),
    personalNote,
  };
}

/** One item per line, blank lines dropped. */
export const lines = (v: FormDataEntryValue | null) =>
  String(v ?? "")
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 40);

/** Comma- or line-separated list. */
export const list = (v: FormDataEntryValue | null) =>
  String(v ?? "")
    .split(/[,\n]/)
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 30);

export const text = (v: FormDataEntryValue | null, max = 2000) => String(v ?? "").trim().slice(0, max);

const DAY = new Intl.DateTimeFormat("en-US", { weekday: "short", timeZone: "UTC" });
const DATE = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
const LONG = new Intl.DateTimeFormat("en-US", { weekday: "long", month: "long", day: "numeric", timeZone: "UTC" });

const asDate = (d: string | Date) => (d instanceof Date ? d : new Date(`${d.slice(0, 10)}T00:00:00Z`));
export const weekday = (d: string | Date) => DAY.format(asDate(d));
export const shortDate = (d: string | Date) => DATE.format(asDate(d));
export const longDate = (d: string | Date) => LONG.format(asDate(d));
export const dayOfMonth = (d: string | Date) => asDate(d).getUTCDate();

/** Local calendar date as YYYY-MM-DD (dates in plans have no time zone). */
export function todayISO(now = new Date()) {
  const tz = new Date(now.getTime() - now.getTimezoneOffset() * 60000);
  return tz.toISOString().slice(0, 10);
}

export function mondayOf(iso: string) {
  const d = asDate(iso);
  const dow = (d.getUTCDay() + 6) % 7;
  d.setUTCDate(d.getUTCDate() - dow);
  return d.toISOString().slice(0, 10);
}

export function addDays(iso: string, n: number) {
  const d = asDate(iso);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export function ageFrom(birthMonth: string | null) {
  if (!birthMonth) return null;
  const b = asDate(birthMonth);
  const now = new Date();
  let years = now.getUTCFullYear() - b.getUTCFullYear();
  if (now.getUTCMonth() < b.getUTCMonth()) years -= 1;
  return years;
}

export const PARTICIPATION: Record<string, string> = {
  dove_in: "Dove right in",
  joined_some: "Joined in for some of it",
  watched: "Watched and listened",
  not_today: "Not today",
};

export const MOOD: Record<string, string> = { sunny: "A sunny week", mixed: "A mixed week", cloudy: "A cloudy week" };

export const PERMISSIONS: { key: string; label: string }[] = [
  { key: "can_view_plan", label: "See weekly plans and activities" },
  { key: "can_log_observations", label: "Mark activities done and share observations" },
  { key: "can_view_photos", label: "See photos" },
  { key: "can_upload_photos", label: "Add photos" },
  { key: "can_view_support_needs", label: "See support needs in full" },
  { key: "can_view_documents", label: "See documents" },
  { key: "can_message_team", label: "Message the Village Explorers team" },
];

/** Postgres raises friendly messages; strip driver noise before showing them. */
/*
  What a person sees when something can't be done: what happened and what to
  do next, in plain words. Database messages that are already written for
  people pass through; the common technical ones are translated here.
*/
const FRIENDLY: [RegExp, string][] = [
  [/not assigned to this family|only an assigned admin/i, "You're not assigned to this family yet. An owner or admin can assign you from Families (with a short reason), then try again."],
  [/row-level security|permission denied/i, "You don't have permission to do that. If you think you should, ask an owner or admin to check your access."],
  [/duplicate key/i, "That already exists, so nothing new was added."],
  [/violates check constraint|invalid input syntax|out of range/i, "Something in the form wasn't in the expected format. Check the highlighted fields and try again."],
  [/violates foreign key/i, "That item no longer exists (it may have been removed). Reload the page and try again."],
  [/membership required to add a child/i, "This family needs an active or trial membership before children can be added. Set it on the family's page."],
  [/membership allows (\d+) (children|caregivers)/i, "This family's membership doesn't allow more. Change the plan on the family's page first."],
  [/publish the library activities in this plan first/i, "Some activities in this week are still drafts. Publish them in the Learning library, then publish the week."],
  [/sample content can't be added to the production/i, "Sample content can't go live. Edit it into your own words and mark it as yours first."],
  [/fetch failed|ECONNREFUSED|timeout/i, "We couldn't reach the database just now. Wait a moment and try again; if it keeps happening, send a technical help request."],
];

export function friendly(e: unknown) {
  const m = e instanceof Error ? e.message : String(e);
  for (const [re, msg] of FRIENDLY) if (re.test(m)) return msg;
  const out = m.replace(/^error:\s*/i, "").slice(0, 200);
  return out ? out.charAt(0).toUpperCase() + out.slice(1) + (/[.!?]$/.test(out) ? "" : ".") : "Something went wrong. Please try again.";
}
