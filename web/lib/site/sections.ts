/*
  What owners and admins can edit on the public website, in one place.

  Each section lists its fields. The admin editor draws its form from this
  list and the server checks every save against the same list, so the two
  can't drift. Anything not listed here (logo, colors, fonts, headline
  artwork, page layout, links and buttons) can't be changed from the admin
  portal. Values are plain text: no HTML is ever stored or rendered.

  Default wording comes from content/site.ts and is what visitors see until a
  section is published for the first time.
*/
import { faqs, founders, hero, membershipIncludes, philosophy, sampleActivity, steps } from "../../content/site.ts";

type Base = { key: string; label: string; hint?: string };
export type Field =
  | (Base & { type: "text"; max: number; rows?: number; optional?: boolean })
  /** One entry per line, or per paragraph (blank line between). */
  | (Base & { type: "lines"; max: number; min: number; maxItems: number; rows?: number; paragraphs?: boolean })
  | (Base & { type: "number"; min: number; max: number })
  | (Base & { type: "toggle" })
  | (Base & { type: "date" })
  | (Base & { type: "select"; options: Record<string, string> })
  | (Base & { type: "photo" })
  | (Base & { type: "group"; fields: Field[] })
  /** A list. "fixed" lists keep their length and order because the page artwork depends on it. */
  | (Base & { type: "items"; itemLabel: string; titleKey: string; fields: Field[]; min: number; maxItems: number; fixed?: boolean });

export const ANNOUNCEMENT_LINKS: Record<string, string> = {
  "": "No link",
  "/sign-up": "Join the Village",
  "/sample-activities": "Sample Activities",
  "/how-it-works": "How It Works",
  "/founders": "Meet the Founders",
  "/memberships": "Memberships",
  "/faq": "FAQ",
};

type Activity = { title: string; theme: string; ages: string; minutes: number; materials: string[]; steps: string[]; ask: string };

const DEFAULTS = {
  home: {
    eyebrow: hero.eyebrow,
    lede: hero.lede,
    note: "We plan every week ourselves and adapt each activity so more children can join in. We're both fluent in American Sign Language.",
    closing: "Joining starts with a few questions about your family's week. There's no payment and no account yet. Bianca and Alex read every inquiry and reply by email.",
  },
  learn: {
    lede: "Young children learn by doing, wondering and repeating. Our job is to make that easy to do at home, in the time families really have.",
    cards: philosophy,
    aside: "Bianca and Alex adapt activities for children with disabilities and different learning needs, and both use American Sign Language.",
  },
  how_it_works: {
    lede: "No logins to juggle and no lesson plans to write. You tell us about your family once, then a little more each week.",
    steps,
  },
  founders,
  sample_activities: { main: sampleActivity, more: [] as Activity[] },
  announcement: { show: false, text: "", link: "", until: "" },
  faqs: { items: faqs },
  memberships: {
    lede: "Every membership covers your child's weekly plan and everyone who helps care for them.",
    note: "Plans and pricing are being finalised, so nothing can be bought yet.",
    includes: membershipIncludes,
  },
};

export type SiteContent = typeof DEFAULTS;
export type SectionKey = keyof SiteContent;
export type Announcement = SiteContent["announcement"];

const band = (key: string, label: string): Field => ({
  type: "group", key, label,
  fields: [
    { type: "lines", key: "steps", label: "Steps, one per line", max: 200, min: 2, maxItems: 8, rows: 5 },
    { type: "text", key: "tip", label: "Caregiver tip", max: 200, rows: 2 },
  ],
});

export const SECTIONS: Record<SectionKey, { title: string; about: string; preview: string; locked?: string; fields: Field[] }> = {
  announcement: {
    title: "Announcement",
    about: "A short notice across the top of every public page.",
    preview: "/",
    fields: [
      { type: "toggle", key: "show", label: "Show the announcement" },
      { type: "text", key: "text", label: "Message", hint: "One or two short sentences.", max: 160, rows: 2, optional: true },
      { type: "select", key: "link", label: "Link to", options: ANNOUNCEMENT_LINKS },
      { type: "date", key: "until", label: "Last day to show it", hint: "Optional. It comes down by itself after this day (Ohio time)." },
    ],
  },
  home: {
    title: "Homepage welcome",
    about: "The words around the headline, your short note, and the invitation at the end of the page.",
    preview: "/",
    locked: "The headline \"Playful learning that fits your family's week\" is hand-shaped artwork, so changing it needs the developer.",
    fields: [
      { type: "text", key: "eyebrow", label: "Small line above the headline", hint: "Shown after \"Welcome to the Village\".", max: 60 },
      { type: "text", key: "lede", label: "Introduction", max: 260, rows: 3 },
      { type: "text", key: "note", label: "Your note", hint: "Appears beside your photos, signed Bianca & Alex.", max: 240, rows: 3 },
      { type: "text", key: "closing", label: "Closing invitation", hint: "At the end of the homepage, above Join the Village.", max: 300, rows: 3 },
    ],
  },
  founders: {
    title: "Founders",
    about: "Your biographies and photos.",
    preview: "/founders",
    locked: "The homepage shows the first paragraph of each biography. The founders page shows all of it.",
    fields: [
      { type: "text", key: "mission", label: "Introduction to both of you", max: 260, rows: 3 },
      {
        type: "items", key: "people", label: "Biographies", itemLabel: "Founder", titleKey: "name", fixed: true, min: 2, maxItems: 2,
        fields: [
          { type: "photo", key: "photo", label: "Photo" },
          { type: "text", key: "role", label: "Role", max: 90 },
          { type: "lines", key: "strengths", label: "Background labels, one per line", max: 50, min: 1, maxItems: 6, rows: 4 },
          { type: "lines", key: "bio", label: "Biography", hint: "Leave a blank line between paragraphs.", max: 900, min: 1, maxItems: 6, rows: 12, paragraphs: true },
        ],
      },
    ],
  },
  sample_activities: {
    title: "Sample activities",
    about: "The activity families can try step by step, plus any extra samples listed below it.",
    preview: "/sample-activities",
    locked: "The activities inside Build Your Explorer on the homepage are part of that tool and aren't edited here.",
    fields: [
      {
        type: "group", key: "main", label: "Main activity",
        fields: [
          { type: "text", key: "title", label: "Title", max: 70 },
          { type: "text", key: "theme", label: "Theme", max: 24 },
          { type: "number", key: "minutes", label: "Minutes", min: 1, max: 120 },
          { type: "lines", key: "materials", label: "Things to gather, one per line", max: 90, min: 1, maxItems: 10, rows: 4 },
          { type: "text", key: "ask", label: "Question to ask afterwards", max: 140 },
          { type: "group", key: "bands", label: "Versions", fields: [band("2-3", "Ages 2–3"), band("4-5", "Ages 4–5"), band("together", "Siblings together")] },
        ],
      },
      {
        type: "items", key: "more", label: "More activities", itemLabel: "Activity", titleKey: "title", min: 0, maxItems: 8,
        fields: [
          { type: "text", key: "title", label: "Title", max: 70 },
          { type: "text", key: "theme", label: "Theme", max: 24 },
          { type: "text", key: "ages", label: "Ages", hint: "For example: Ages 1–2.", max: 30 },
          { type: "number", key: "minutes", label: "Minutes", min: 1, max: 120 },
          { type: "lines", key: "materials", label: "Things to gather, one per line", max: 90, min: 1, maxItems: 10, rows: 4 },
          { type: "lines", key: "steps", label: "Steps, one per line", max: 200, min: 1, maxItems: 8, rows: 5 },
          { type: "text", key: "ask", label: "Question to ask afterwards", max: 140 },
        ],
      },
    ],
  },
  faqs: {
    title: "Questions and answers",
    about: "The FAQ page. The first four also appear on the homepage.",
    preview: "/faq",
    fields: [
      {
        type: "items", key: "items", label: "Questions", itemLabel: "Question", titleKey: "q", min: 1, maxItems: 30,
        fields: [
          { type: "text", key: "q", label: "Question", max: 140 },
          { type: "text", key: "a", label: "Answer", max: 900, rows: 4 },
        ],
      },
    ],
  },
  memberships: {
    title: "Memberships",
    about: "What every membership includes.",
    preview: "/memberships",
    locked: "Prices can't be published until the membership plans are confirmed.",
    fields: [
      { type: "text", key: "lede", label: "Introduction", max: 260, rows: 3 },
      { type: "text", key: "note", label: "Note about availability", max: 200, rows: 2 },
      { type: "lines", key: "includes", label: "Every membership includes, one per line", max: 100, min: 1, maxItems: 10, rows: 6 },
    ],
  },
  learn: {
    title: "How we think about learning",
    about: "The four ideas behind Village Explorers, on the homepage and the Learn page.",
    preview: "/learn",
    fields: [
      { type: "text", key: "lede", label: "Introduction", max: 260, rows: 3 },
      {
        type: "items", key: "cards", label: "The four ideas", itemLabel: "Idea", titleKey: "title", fixed: true, min: 4, maxItems: 4,
        fields: [
          { type: "text", key: "title", label: "Title", max: 40 },
          { type: "text", key: "body", label: "Description", max: 260, rows: 3 },
        ],
      },
      { type: "text", key: "aside", label: "Note about adapting activities", hint: "Shown with the fourth idea on the homepage.", max: 240, rows: 2 },
    ],
  },
  how_it_works: {
    title: "How it works",
    about: "The three steps, on the homepage and the How It Works page.",
    preview: "/how-it-works",
    fields: [
      { type: "text", key: "lede", label: "Introduction", max: 260, rows: 3 },
      {
        type: "items", key: "steps", label: "The three steps", itemLabel: "Step", titleKey: "title", fixed: true, min: 3, maxItems: 3,
        fields: [
          { type: "text", key: "title", label: "Title", max: 50 },
          { type: "text", key: "body", label: "Description", max: 220, rows: 3 },
        ],
      },
    ],
  },
};

export const SECTION_KEYS = Object.keys(SECTIONS) as SectionKey[];
export const isSection = (k: string): k is SectionKey => Object.hasOwn(SECTIONS, k);
export const defaultContent = <K extends SectionKey>(key: K): SiteContent[K] => structuredClone(DEFAULTS[key]);

type Obj = Record<string, unknown>;
export type Errors = Record<string, string>;
const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);

export const PHOTO = /^(?:\/founders\/(?:bianca|alex)\.jpg|image:[0-9a-f-]{36})$/;
/** Where a stored photo value is served from. */
export const photoSrc = (v: string) => (v.startsWith("image:") ? `/media/${v.slice(6)}` : v);

/** An empty entry for a list, for the editor's Add button. */
export function blank(fields: Field[]): Obj {
  return Object.fromEntries(fields.map((f) => [f.key,
    f.type === "lines" || f.type === "items" ? [] : f.type === "group" ? blank(f.fields) : f.type === "number" ? 10 : f.type === "toggle" ? false : ""]));
}

const CONTROL = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g;
const clean = (v: unknown) => (typeof v === "string" ? v.replace(CONTROL, "").replace(/\r\n?/g, "\n").trim() : "");

/** Only listed fields are read from the input; everything else keeps the built-in value. */
function read(fields: Field[], input: Obj, base: Obj, path: string, errors: Errors): Obj {
  const out: Obj = { ...base };
  for (const f of fields) {
    const p = path ? `${path}.${f.key}` : f.key;
    const v = input[f.key];
    if (f.type === "text") {
      const s = f.rows ? clean(v) : clean(v).replace(/\s*\n\s*/g, " ");
      if (!s && !f.optional) errors[p] = "This can't be empty.";
      else if (s.length > f.max) errors[p] = `Keep this to ${f.max} characters. It has ${s.length}.`;
      out[f.key] = s;
    } else if (f.type === "lines") {
      const items = (Array.isArray(v) ? v : []).map((x) => clean(x).replace(/\s*\n\s*/g, " ")).filter(Boolean);
      const unit = f.paragraphs ? "paragraph" : "line";
      const long = items.findIndex((x) => x.length > f.max);
      if (items.length < f.min) errors[p] = f.min === 1 ? "This can't be empty." : `Write at least ${f.min} ${unit}s.`;
      else if (items.length > f.maxItems) errors[p] = `Use up to ${f.maxItems} ${unit}s. There are ${items.length}.`;
      else if (long >= 0) errors[p] = `Keep each ${unit} to ${f.max} characters. Number ${long + 1} has ${items[long].length}.`;
      out[f.key] = items;
    } else if (f.type === "number") {
      const n = typeof v === "number" ? v : Number.NaN;
      if (!Number.isInteger(n) || n < f.min || n > f.max) errors[p] = `Enter a whole number from ${f.min} to ${f.max}.`;
      out[f.key] = n;
    } else if (f.type === "toggle") {
      out[f.key] = v === true;
    } else if (f.type === "date") {
      const s = clean(v);
      if (s && (!/^\d{4}-\d{2}-\d{2}$/.test(s) || Number.isNaN(Date.parse(s)))) errors[p] = "Choose a date.";
      out[f.key] = s;
    } else if (f.type === "select") {
      const s = clean(v);
      if (!Object.hasOwn(f.options, s)) errors[p] = "Choose one of the options.";
      out[f.key] = s;
    } else if (f.type === "photo") {
      const s = clean(v);
      if (!PHOTO.test(s)) errors[p] = "Choose a photo.";
      out[f.key] = s;
    } else if (f.type === "group") {
      out[f.key] = read(f.fields, isObj(v) ? v : {}, isObj(base[f.key]) ? (base[f.key] as Obj) : {}, p, errors);
    } else {
      const items = Array.isArray(v) ? v : [];
      const baseItems = f.fixed && Array.isArray(base[f.key]) ? (base[f.key] as Obj[]) : [];
      if (items.length < f.min || items.length > f.maxItems) {
        errors[p] = f.min === f.maxItems ? `This needs exactly ${f.min}.` : items.length < f.min ? `Add at least ${f.min}.` : `Use up to ${f.maxItems}.`;
      }
      out[f.key] = items.slice(0, f.maxItems).map((x, i) => read(f.fields, isObj(x) ? x : {}, baseItems[i] ?? {}, `${p}.${i}`, errors));
    }
  }
  return out;
}

/** Check a section's content. The value is safe to store only when there are no errors. */
export function validate<K extends SectionKey>(key: K, input: unknown): { value: SiteContent[K]; errors: Errors } {
  const errors: Errors = {};
  const value = read(SECTIONS[key].fields, isObj(input) ? input : {}, defaultContent(key) as Obj, "", errors) as SiteContent[K];
  if (key === "announcement") {
    const a = value as Announcement;
    if (a.show && !a.text) errors.text = "Write the message, or turn the announcement off.";
  }
  return { value, errors };
}

/** Stored content over the built-in wording. A section that no longer fits its rules falls back whole. */
export function resolveContent(rows: { key: string; content: unknown }[]): SiteContent {
  const out = structuredClone(DEFAULTS) as Record<string, unknown>;
  for (const r of rows) {
    if (!isSection(r.key)) continue;
    const { value, errors } = validate(r.key, r.content);
    if (Object.keys(errors).length) console.error(`Website section "${r.key}" doesn't fit its rules; showing the built-in wording.`, Object.keys(errors));
    else out[r.key] = value;
  }
  return out as SiteContent;
}

/** Whether visitors should see the announcement on a given day (YYYY-MM-DD). */
export const announcementOn = (a: Announcement, today: string) => a.show && Boolean(a.text) && (!a.until || a.until >= today);
export const ohioToday = (now = new Date()) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" }).format(now);
