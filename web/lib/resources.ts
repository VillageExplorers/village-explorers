/*
  Family resources: the collections from the original mockup, kept in the
  learning library (master_resources) so Bianca and Alex publish them with
  the same tools. Every read runs under row-level security: a family sees a
  collection only with a membership that includes family resources, and
  anything a published plan uses stays visible regardless.
*/
import type { Queryable } from "@/lib/db/withUser";

export type Collection = "around_the_table" | "on_the_go" | "coloring" | "picky_eater" | "adapted" | "training";

export const COLLECTIONS: Record<Collection, { slug: string; title: string; short: string; intro: string; kinds: string[] }> = {
  around_the_table: {
    slug: "around-the-table", title: "Around the Table", short: "Table",
    intro: "One tap, one card: a conversation prompt or a quick game, short enough to read aloud with the phone put down.",
    kinds: ["activity"],
  },
  on_the_go: {
    slug: "on-the-go", title: "On the Go", short: "On the Go",
    intro: "Quick ideas for outings, waiting rooms and rides.",
    kinds: ["activity"],
  },
  coloring: {
    slug: "coloring", title: "Coloring Sheets", short: "Coloring",
    intro: "Preview and print themed coloring sheets.",
    kinds: ["printable"],
  },
  picky_eater: {
    slug: "picky-eater", title: "Picky Eater Corner", short: "Mealtimes",
    intro: "Practical mealtime ideas, simple swaps and family recipes.",
    kinds: ["caregiver_guide", "recipe"],
  },
  adapted: {
    slug: "special-education", title: "Special Education Activity Support", short: "Adapted activities",
    intro: "Inclusive activities, and help adapting a Village Explorers activity to how your child learns and joins in.",
    kinds: ["activity"],
  },
  training: {
    slug: "training", title: "Caregiver Video Training", short: "Video training",
    intro: "Short guides for caregivers, each with a summary and a transcript.",
    kinds: ["video"],
  },
};

export const bySlug = (slug: string) =>
  (Object.entries(COLLECTIONS) as [Collection, (typeof COLLECTIONS)[Collection]][]).find(([, c]) => c.slug === slug)?.[0] ?? null;

export const TRAINING_CATEGORIES: Record<string, string> = {
  activity_guides: "Activity guides",
  child_language: "Understanding child language",
  positive_discipline: "Positive discipline by age",
  everyday_learning: "Learning through everyday activities",
};
export const AGE_BANDS: Record<string, string> = { infants: "Infants", toddlers: "Toddlers", preschoolers: "Preschoolers", school_age: "School-age" };
export const SETTINGS: Record<string, string> = { outing: "Outings", waiting: "Waiting rooms", ride: "Rides" };
export const SUPPORT: Record<string, string> = {
  visual: "Visual routines", sensory: "Sensory alternatives", movement: "Movement and fine motor", communication: "Ways to communicate or respond",
};

export type ResourceBody = {
  card?: "topic" | "game"; prompt?: string; toddler?: string; steps?: string[]; goal?: string; materials?: string[];
  setting?: string; tips?: string[]; ingredients?: string[]; prep_minutes?: number; serves?: string; vary?: string; season?: string;
  category?: string; age_band?: string; video_url?: string; transcript?: string; captions?: string; support?: string;
  another_way?: { shorter?: string; swaps?: string; siblings?: string };
};

export type Resource = {
  id: string; kind: string; collection: Collection | null; title: string; theme: string | null; summary: string;
  age_min: number; age_max: number; minutes: number | null; status: string; sample: boolean; position: number;
  tags: string[]; related: string[]; body: ResourceBody; favorite: boolean; files: { id: string; filename: string; content_type: string }[];
};

const COLS = `m.id, m.kind::text, m.collection, m.title, m.theme, m.summary, m.age_min, m.age_max, m.minutes, m.status::text, m.sample,
  m.position, m.tags, m.related, m.body,
  exists (select 1 from resource_favorites f where f.master_id = m.id and f.user_id = auth.uid()) favorite,
  coalesce((select jsonb_agg(jsonb_build_object('id', lf.id, 'filename', lf.filename, 'content_type', lf.content_type) order by lf.created_at)
            from library_files lf where lf.master_id = m.id), '[]'::jsonb) files`;

/** Published resources in a collection (staff also see drafts when `all`). */
export async function listResources(q: Queryable, collection: Collection, opts: { all?: boolean } = {}): Promise<Resource[]> {
  return (await q.query<Resource>(
    `select ${COLS} from master_resources m where m.collection = $1 and ($2 or m.status = 'published')
     order by m.status = 'archived', m.position, m.title`, [collection, Boolean(opts.all)])).rows;
}

export async function getResource(q: Queryable, id: string): Promise<Resource | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  return (await q.query<Resource>(`select ${COLS} from master_resources m where m.id = $1`, [id])).rows[0] ?? null;
}

/** Related resources the person can open (unreadable ones simply don't come back). */
export async function relatedResources(q: Queryable, ids: string[]): Promise<Resource[]> {
  if (!ids.length) return [];
  return (await q.query<Resource>(
    `select ${COLS} from master_resources m where m.id = any($1::uuid[]) and m.status = 'published' order by m.collection, m.position`, [ids])).rows;
}

export async function favorites(q: Queryable): Promise<Resource[]> {
  return (await q.query<Resource>(
    `select ${COLS} from master_resources m join resource_favorites f on f.master_id = m.id and f.user_id = auth.uid()
     where m.status = 'published' order by f.created_at desc`)).rows;
}

export async function resourcesAllowed(q: Queryable): Promise<boolean> {
  return (await q.query<{ ok: boolean }>("select family_resources_allowed() ok")).rows[0]?.ok ?? false;
}

/** Where a resource opens in the family portal. */
export const resourceHref = (r: Pick<Resource, "id" | "collection">) =>
  r.collection === "around_the_table" ? `/portal/table?card=${r.id}` : `/portal/resources/item/${r.id}`;

/** Weekend Preview: the child's next published week after this one. */
export async function weekendPreview(q: Queryable, childId: string, afterWeek: string) {
  const plan = (await q.query<{ id: string; week_start: string; weekend_note: string | null }>(
    `select id, week_start::text, weekend_note from weekly_plans where child_id = $1 and status = 'published' and week_start > $2::date
     order by week_start limit 1`, [childId, afterWeek])).rows[0];
  if (!plan) return null;
  const items = (await q.query<{ title: string; theme: string | null; materials: string[] | null }>(
    `select m.title, m.theme,
            coalesce((select array_agg(x) from jsonb_array_elements_text(coalesce(a.changes -> 'materials', m.body -> 'materials')) x), '{}') materials
     from plan_items i join master_resources m on m.id = i.master_id left join resource_adaptations a on a.id = i.adaptation_id
     where i.plan_id = $1 order by i.scheduled_on nulls last, i.position`, [plan.id])).rows;
  const themes = [...new Set(items.map((i) => i.theme).filter(Boolean))] as string[];
  const materials = [...new Set(items.flatMap((i) => i.materials ?? []))];
  return { ...plan, themes, materials, titles: items.map((i) => i.title) };
}

/** The current plan's featured Around the Table card, if any. */
export async function featuredCard(q: Queryable, planId: string): Promise<Resource | null> {
  const fid = (await q.query<{ f: string | null }>("select featured_card f from weekly_plans where id = $1", [planId])).rows[0]?.f;
  return fid ? getResource(q, fid) : null;
}

export const SAMPLE_NOTE = "Sample content for testing. Not yet reviewed by Bianca and Alex.";
