/*
  Directive 005: the security review's regression tests, plus family
  resources, highlights, favorites, notifications, membership states,
  account recovery and the operations center. Fictional records only.
  Run: npm run test:db
*/
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { openTestDb, type TestDb } from "./harness.ts";
import { withUser, type Queryable } from "../../lib/db/withUser.ts";

const id = (s: string) => `00000000-0000-4000-8000-0000000000${s}`;
const U = { admin: id("a1"), educator: id("a2"), tech: id("a3"), morgan: id("b1"), riley: id("b2"), sam: id("b3"), ada: id("b4"), pat: id("b5"), jordan: id("b7"), dana: id("d1") };
const C = { juniper: id("c1"), wren: id("c2"), otis: id("c3"), bramble: id("c4") };
const FERN = id("f1");
const BROOK = id("f2");
const ALLERGY_TPL = "00000000-0000-4000-8000-000000000602";
const JUNIPER_PLAN = "00000000-0000-4000-8000-000000000301";
const WREN_PLAN = "00000000-0000-4000-8000-000000000302";
const LEAF = "00000000-0000-4000-8000-000000000101";
const CARD = "00000000-0000-4000-8000-000000000801";
const FEATURED = "00000000-0000-4000-8000-000000000802";
const STAFF = new Set([U.admin, U.educator, U.tech]);

let db: TestDb;
before(async () => {
  db = await openTestDb();
});
after(() => db.close());

type Q = Queryable & { rollback(): Promise<void> };
async function as<R>(user: string, fn: (q: Queryable) => Promise<R>): Promise<R> {
  let out!: R;
  await withUser(db, user, async (q) => {
    out = await fn(q);
    await (q as Q).rollback();
  }, { aal: STAFF.has(user) ? "aal2" : "aal1" }).catch((e) => {
    if (!/rollback/i.test(String(e?.message))) throw e;
  });
  return out;
}
async function become(q: Queryable, user: string) {
  await q.query("select set_config('request.jwt.claims', $1, true)",
    [JSON.stringify({ sub: user, role: "authenticated", aal: STAFF.has(user) ? "aal2" : "aal1" })]);
}
async function asOwner<T = Record<string, unknown>>(q: Queryable, sql: string, params: unknown[] = []) {
  await q.query("reset role");
  try {
    return (await q.query<T>(sql, params)).rows;
  } finally {
    await q.query("set local role authenticated");
  }
}
const n = async (q: Queryable, sql: string, params: unknown[] = []) => Number((await q.query<{ n: string }>(sql, params)).rows[0].n);
const vals = async (q: Queryable, sql: string, params: unknown[] = []) =>
  (await q.query<{ v: string }>(sql, params)).rows.map((r) => String(r.v)).sort();
async function refuses(q: Queryable, sql: string, params: unknown[], re: RegExp) {
  await q.query("savepoint r");
  try {
    await q.query(sql, params);
  } catch (e) {
    await q.query("rollback to savepoint r");
    assert.match(String((e as Error).message), re);
    return;
  }
  await q.query("release savepoint r");
  assert.fail(`expected ${re} from: ${sql}`);
}
async function blocked(q: Queryable, sql: string, params: unknown[] = []) {
  await q.query("savepoint b");
  try {
    await q.query(sql, params);
    await q.query("release savepoint b");
    return false;
  } catch {
    await q.query("rollback to savepoint b");
    return true;
  }
}
const seesDoc = (q: Queryable, doc: string) => q.query("select 1 from documents where id = $1", [doc]).then((r) => r.rows.length === 1);
const path = (fam: string, child: string, doc: string, ext = "pdf") => `${fam}/${child}/${doc}.${ext}`;

// ---------- Security review: forms and files ----------
test("security: a file saved with a draft stays private to its uploader until the form is sent", async () => {
  await as(U.morgan, async (q) => {
    const [{ id: req }] = await asOwner<{ id: string }>(q,
      `insert into form_requests (template_id, template_version, family_id, child_id, title, description, fields, requires_signature, requested_by)
       values ($1, 1, $2, $3, 'Immunisation record', '', '[{"key": "record", "label": "Upload the record", "type": "file", "required": true}]', false, $4) returning id`,
      [ALLERGY_TPL, FERN, C.juniper, U.admin]);
    const doc = randomUUID();
    await q.query("select attach_form_file($1, $2, $3, 'record.pdf', 'application/pdf')", [req, doc, path(FERN, C.juniper, doc)]);
    await q.query("select save_form_draft($1, $2)", [req, JSON.stringify({ record: doc })]);
    assert.equal(await seesDoc(q, doc), true, "the uploader sees their own draft file");
    for (const u of [U.admin, U.educator, U.riley, U.sam, U.jordan, U.dana]) {
      await become(q, u);
      assert.equal(await seesDoc(q, doc), false, `${u} must not see a draft's file`);
    }
    await become(q, U.morgan);
    await q.query("select submit_form($1, $2, null)", [req, JSON.stringify({ record: doc })]);
    for (const [u, expected] of [[U.admin, true], [U.riley, true], [U.sam, false], [U.jordan, false]] as const) {
      await become(q, u);
      assert.equal(await seesDoc(q, doc), expected, `${u} after submission`);
    }
    // A second file attached but never sent stays with its uploader.
    await become(q, U.admin);
    await q.query("select review_form($1, 'returned', 'Please add the second page')", [req]);
    await become(q, U.morgan);
    const extra = randomUUID();
    await q.query("select attach_form_file($1, $2, $3, 'page2.pdf', 'application/pdf')", [req, extra, path(FERN, C.juniper, extra)]);
    await become(q, U.admin);
    assert.equal(await seesDoc(q, extra), false);
    assert.equal(await seesDoc(q, doc), true, "the first, submitted file is still on the form");
  });
});

test("security: when a caregiver loses access, their assigned form returns to the guardians and the draft is discarded", async () => {
  await as(U.admin, async (q) => {
    const req = (await q.query<{ id: string }>("select send_form($1, $2, $3, null, $4) id", [ALLERGY_TPL, FERN, C.juniper, U.sam])).rows[0].id;
    await become(q, U.sam);
    await q.query("select save_form_draft($1, $2)", [req, JSON.stringify({ allergies: "Fictional unsent draft" })]);
    await become(q, U.morgan);
    assert.equal(await n(q, "select count(*) n from form_drafts where request_id = $1", [req]), 0, "guardians never see the nanny's draft");
    await q.query("select revoke_caregiver($1, $2)", [C.juniper, U.sam]);
    const [r] = await asOwner<{ assignee_id: string | null; status: string; drafts: string }>(q,
      "select assignee_id, status, (select count(*) from form_drafts where request_id = r.id) drafts from form_requests r where id = $1", [req]);
    assert.deepEqual({ ...r, drafts: Number(r.drafts) }, { assignee_id: null, status: "open", drafts: 0 });
    assert.equal((await q.query<{ ok: boolean }>("select can_answer_form(r) ok from form_requests r where id = $1", [req])).rows[0].ok, true);
    assert.ok((await vals(q, "select title v from notifications where kind = 'form'")).some((t) => t.includes("Allergies")),
      "the guardians are told the form is theirs to fill in");
    await become(q, U.sam);
    assert.equal(await n(q, "select count(*) n from form_requests where id = $1", [req]), 0);
  });
});

test("security: a revoked caregiver loses records, files, highlights, favorites and notifications at once", async () => {
  await as(U.sam, async (q) => {
    await q.query("insert into highlights (child_id, family_id, author_id, kind, body, audience) values ($1, $2, $3, 'win', 'Counted to ten (fictional)', 'circle')",
      [C.juniper, FERN, U.sam]);
    await q.query("insert into resource_favorites (master_id) values ($1)", [CARD]);
    const before = {
      docs: await n(q, "select count(*) n from documents"),
      highlights: await n(q, "select count(*) n from highlights"),
      favorites: await n(q, "select count(*) n from resource_favorites"),
      notes: await n(q, "select count(*) n from notifications"),
      threads: await n(q, "select count(*) n from message_threads"),
    };
    assert.ok(before.docs > 0 && before.highlights > 0 && before.favorites > 0 && before.notes > 0 && before.threads > 0, JSON.stringify(before));
    await become(q, U.morgan);
    await q.query("select revoke_caregiver($1, $2)", [C.juniper, U.sam]);
    await become(q, U.sam);
    for (const t of ["documents", "highlights", "resource_favorites", "notifications", "message_threads", "children", "weekly_plans"]) {
      assert.equal(await n(q, `select count(*) n from ${t}`), 0, t);
    }
    assert.equal(await n(q, "select count(*) n from master_resources where collection is not null"), 0, "no family resources either");
  });
});

test("security: blended families: Jordan sees nothing of Juniper, even shared highlights and plan news", async () => {
  await as(U.admin, async (q) => {
    await become(q, U.sam);
    await q.query("insert into highlights (child_id, family_id, author_id, kind, body, audience) values ($1, $2, $3, 'quote', 'A funny line (fictional)', 'circle')",
      [C.juniper, FERN, U.sam]);
    await become(q, U.admin);
    await q.query("update weekly_plans set status = 'draft' where id = $1", [JUNIPER_PLAN]);
    await q.query("select publish_plan($1)", [JUNIPER_PLAN]);
    await become(q, U.jordan);
    assert.equal(await n(q, "select count(*) n from highlights"), 0);
    assert.equal(await n(q, "select count(*) n from notifications where child_id = $1", [C.juniper]), 0);
    assert.equal(await n(q, "select count(*) n from form_requests where child_id = $1", [C.juniper]), 0);
    await become(q, U.riley);
    assert.equal(await n(q, "select count(*) n from highlights"), 1, "Juniper's other parent does");
  });
});

// ---------- Highlights ----------
test("highlights: 'Bianca only' stays with the team; photos follow consent; authors remove their own", async () => {
  await as(U.sam, async (q) => {
    const team = (await q.query<{ id: string }>("insert into highlights (child_id, family_id, author_id, kind, body, audience) values ($1, $2, $3, 'win', 'Only for Bianca (fictional)', 'team') returning id",
      [C.juniper, FERN, U.sam])).rows[0].id;
    const photo = (await q.query<{ id: string }>("insert into highlights (child_id, family_id, author_id, kind, body, audience) values ($1, $2, $3, 'photo', 'Leaf map', 'team') returning id",
      [C.juniper, FERN, U.sam])).rows[0].id;
    const doc = randomUUID();
    await q.query(`insert into documents (id, family_id, child_id, kind, storage_path, filename, content_type, uploaded_by, highlight_id)
                   values ($1, $2, $3, 'photo', $4, 'leaf.png', 'image/png', $5, $6)`, [doc, FERN, C.juniper, path(FERN, C.juniper, doc, "png"), U.sam, photo]);
    for (const [u, sees] of [[U.sam, 2], [U.admin, 2], [U.morgan, 0], [U.riley, 0], [U.ada, 0]] as const) {
      await become(q, u);
      assert.equal(await n(q, "select count(*) n from highlights where id = any($1)", [[team, photo]]), sees, `${u}`);
      assert.equal(await seesDoc(q, doc), sees > 0, `${u} photo file`);
    }
    // Ada (photos only, no notes) can't add highlights; Morgan can't remove Sam's.
    await become(q, U.ada);
    assert.ok(await blocked(q, "insert into highlights (child_id, family_id, author_id, kind, body, audience) values ($1, $2, $3, 'win', 'nope', 'circle')", [C.juniper, FERN, U.ada]));
    await become(q, U.morgan);
    await refuses(q, "select remove_highlight($1)", [team], /not found/);
    // Photo-storage consent withdrawn: the photo highlight and file disappear, the win stays.
    await asOwner(q, "insert into consent_records (family_id, type, granted, policy_version, recorded_by) values ($1, 'photo_storage', false, 'draft-0.1', $2)", [FERN, U.morgan]);
    await become(q, U.sam);
    assert.deepEqual(await vals(q, "select kind v from highlights"), ["win"]);
    assert.equal(await seesDoc(q, doc), false);
    assert.equal((await q.query<{ p: string | null }>("select remove_highlight($1) p", [team])).rows[0].p, null);
    assert.equal(await n(q, "select count(*) n from highlights"), 0);
  });
});

test("highlights: bring them into your own weekly check-in only", async () => {
  await as(U.sam, async (q) => {
    const h = (await q.query<{ id: string }>("insert into highlights (child_id, family_id, author_id, kind, body, audience) values ($1, $2, $3, 'win', 'Stacked six cups (fictional)', 'circle') returning id",
      [C.juniper, FERN, U.sam])).rows[0].id;
    const ci = (await q.query<{ id: string }>("insert into weekly_checkins (child_id, week_start, author_id, highlights) values ($1, '2026-11-30', $2, 'Good week') returning id",
      [C.juniper, U.sam])).rows[0].id;
    assert.equal((await q.query<{ n: number }>("select attach_highlights($1, $2) n", [ci, [h]])).rows[0].n, 1);
    await become(q, U.morgan);
    await refuses(q, "select attach_highlights($1, $2)", [ci, [h]], /check-in not found/);
    await become(q, U.admin);
    assert.deepEqual(await vals(q, "select body v from highlights where checkin_id = $1", [ci]), ["Stacked six cups (fictional)"]);
  });
});

// ---------- Family resources and membership ----------
test("membership: family resources need the entitlement; a lapse never hides the family's records", async () => {
  const resources = (q: Queryable) => n(q, "select count(*) n from master_resources where collection is not null");
  assert.ok((await as(U.morgan, resources)) >= 20, "tier $29 includes the resource collections");
  assert.ok((await as(U.sam, resources)) >= 20, "so do its approved caregivers");
  assert.equal(await as(U.dana, resources), 0, "tier $9 is communication and documentation only");

  await as(U.morgan, async (q) => {
    const records = async () => ({
      plans: await n(q, "select count(*) n from weekly_plans"),
      leaf: await n(q, "select count(*) n from master_resources where id = $1", [LEAF]),
      featured: await n(q, "select count(*) n from master_resources where id = $1", [FEATURED]),
      forms: await n(q, "select count(*) n from form_requests"),
      docs: await n(q, "select count(*) n from documents"),
      threads: await n(q, "select count(*) n from message_threads"),
    });
    const had = await records();
    await asOwner(q, "select apply_billing_event($1, 'evt_test_failed_1', 'payment_failed', null, null, 2900, true)", [FERN]);
    assert.ok((await resources(q)) >= 20, "the payment-recovery grace keeps resources");
    assert.ok((await vals(q, "select title v from notifications where kind = 'billing'")).length === 1, "the account holder is told");
    await asOwner(q, "update family_memberships set grace_until = now() - interval '1 minute' where family_id = $1", [FERN]);
    assert.equal(await resources(q), 1, "after the grace only the plan's featured card is left");
    assert.deepEqual(await records(), had, "plans, their activities, forms, documents and messages all stay");
    assert.equal((await asOwner<{ ok: boolean }>(q, "select apply_billing_event($1, 'evt_test_failed_1', 'payment_failed', null, null, 2900, true) ok", [FERN]))[0].ok, false,
      "a resent event is ignored");
    await asOwner(q, "select apply_billing_event($1, 'evt_test_paid_1', 'payment_recovered', null, now() + interval '1 month', 2900, true)", [FERN]);
    assert.ok((await resources(q)) >= 20);
    await refuses(q, "select apply_billing_event($1, 'evt_x', 'payment_succeeded', null, null, 2900, true)", [FERN], /permission denied/);
    await q.query("reset role");
    await refuses(q, "select apply_billing_event($1, 'evt_live', 'payment_succeeded', null, null, 2900, false)", [FERN], /live payments are not enabled/);
    await q.query("set local role authenticated");
  });
});

test("membership: only the account holder cancels; billing history is the account holder's and the team's", async () => {
  await as(U.morgan, async (q) => {
    await become(q, U.riley);
    await refuses(q, "select request_cancellation($1)", [FERN], /only the account holder/);
    await become(q, U.morgan);
    await q.query("select request_cancellation($1)", [FERN]);
    assert.deepEqual(await vals(q, "select cancel_at_period_end::text v from family_memberships where family_id = $1", [FERN]), ["true"]);
    assert.ok((await n(q, "select count(*) n from master_resources where collection is not null")) >= 20, "access lasts until the period ends");
    await q.query("select withdraw_cancellation($1)", [FERN]);
    assert.deepEqual(await vals(q, "select kind v from billing_events"), ["cancellation_requested", "cancellation_withdrawn"]);
    for (const u of [U.riley, U.sam, U.dana]) {
      await become(q, u);
      assert.equal(await n(q, "select count(*) n from billing_events"), 0, u);
    }
    await become(q, U.educator);
    await refuses(q, "select record_test_billing_event($1, 'payment_failed')", [FERN], /assigned admin/);
    await become(q, U.admin);
    await q.query("select record_test_billing_event($1, 'payment_failed')", [FERN]);
    assert.deepEqual(await vals(q, "select status::text v from family_memberships where family_id = $1", [FERN]), ["past_due"]);
  });
});

test("resources: favorites follow the adult; resources a family can't open can't be favorited", async () => {
  await as(U.sam, async (q) => {
    await q.query("insert into resource_favorites (master_id) values ($1)", [CARD]);
    await become(q, U.morgan);
    assert.equal(await n(q, "select count(*) n from resource_favorites"), 0, "favorites are personal");
    await become(q, U.dana);
    assert.ok(await blocked(q, "insert into resource_favorites (master_id) values ($1)", [CARD]));
    assert.ok(await blocked(q, "insert into resource_favorites (user_id, master_id) values ($1, $2)", [U.sam, LEAF]));
  });
});

test("resources: staff publish; only owners and admins approve sample content; files follow the resource", async () => {
  await as(U.educator, async (q) => {
    const m = (await q.query<{ id: string }>(
      `insert into master_resources (kind, collection, sample, title, age_min, age_max, body, status) values ('activity', 'on_the_go', true, 'Draft idea', 2, 6, '{"steps": ["one"]}', 'draft') returning id`)).rows[0].id;
    await become(q, U.morgan);
    assert.equal(await n(q, "select count(*) n from master_resources where id = $1", [m]), 0, "drafts are staff-only");
    await become(q, U.educator);
    await q.query("select publish_resource($1, 'published')", [m]);
    await refuses(q, "select approve_resource($1)", [m], /owner or admin/);
    await become(q, U.morgan);
    assert.equal(await n(q, "select count(*) n from master_resources where id = $1 and sample", [m]), 1, "families see it, labelled sample");
    assert.ok(await blocked(q, "insert into master_resources (kind, title, age_min, age_max) values ('activity', 'x', 2, 3)"));
    assert.equal(await n(q, "select count(*) n from library_files"), 2, "coloring sheet files open for an entitled family");
    await become(q, U.admin);
    await q.query("select approve_resource($1)", [m]);
    assert.deepEqual(await vals(q, "select sample::text v from master_resources where id = $1", [m]), ["false"]);
    await become(q, U.dana);
    assert.equal(await n(q, "select count(*) n from library_files"), 0);
    await refuses(q, "insert into master_resources (kind, collection, title, age_min, age_max, body) values ('activity', 'around_the_table', 'Bad card', 2, 3, '{}')", [], /row-level security|violates/);
  });
  await as(U.admin, async (q) => {
    await refuses(q, "insert into master_resources (kind, collection, title, age_min, age_max, body) values ('activity', 'around_the_table', 'No card type', 2, 3, '{}')", [], /master_collection_kind/);
    await refuses(q, "insert into master_resources (kind, collection, title, age_min, age_max, body) values ('video', 'training', 'Bad link', 2, 3, '{\"video_url\": \"javascript:alert(1)\"}')", [], /master_video_url/);
  });
});

// ---------- Notifications ----------
test("notifications: the right people, only while they still have access", async () => {
  await as(U.admin, async (q) => {
    await q.query("select publish_plan($1)", [WREN_PLAN]);
    const told = async (u: string) => { await become(q, u); return n(q, "select count(*) n from notifications where kind = 'plan' and child_id = $1", [C.wren]); };
    assert.deepEqual({ morgan: await told(U.morgan), riley: await told(U.riley), ada: await told(U.ada), sam: await told(U.sam), jordan: await told(U.jordan), dana: await told(U.dana) },
      { morgan: 1, riley: 1, ada: 0, sam: 0, jordan: 0, dana: 0 }, "guardians of Wren; Ada can't see plans");

    // A note to the owners and admins tells the admins, not the educator or the other guardian.
    await become(q, U.morgan);
    const t = randomUUID();
    await q.query("insert into message_threads (id, family_id, child_id, subject, created_by, audience) values ($1, $2, $3, 'Private note', $4, 'admins')", [t, FERN, C.juniper, U.morgan]);
    await q.query("insert into messages (thread_id, author_id, body) values ($1, $2, 'Fictional')", [t, U.morgan]);
    for (const [u, expected] of [[U.admin, 1], [U.educator, 0], [U.riley, 0], [U.morgan, 0]] as const) {
      await become(q, u);
      assert.equal(await n(q, "select count(*) n from notifications where kind = 'message' and href like '%' || $1", [t]), expected, `${u}`);
    }
    await become(q, U.admin);
    assert.deepEqual(await vals(q, "select href v from notifications where href like '%' || $1", [t]), [`/admin/messages/${t}`]);
    // A second message refreshes the same notification instead of adding another.
    await q.query("insert into messages (thread_id, author_id, body) values ($1, $2, 'Reply')", [t, U.admin]);
    await become(q, U.morgan);
    await q.query("insert into messages (thread_id, author_id, body) values ($1, $2, 'One more')", [t, U.morgan]);
    await become(q, U.admin);
    assert.equal(await n(q, "select count(*) n from notifications where href like '%' || $1 and read_at is null", [t]), 1);
    assert.equal((await q.query<{ n: number }>("select mark_notifications_read(null) n")).rows[0].n >= 1, true);
    assert.equal(await n(q, "select count(*) n from notifications where read_at is null"), 0);
    // Nobody writes notifications directly.
    assert.ok(await blocked(q, "insert into notifications (user_id, kind, title) values ($1, 'admin', 'Forged')", [U.morgan]));
    await become(q, U.morgan);
    assert.ok(await blocked(q, "update notifications set title = 'x'"), "no update grant either");
  });
});

test("notifications: preferences, held emails, reminders and admin alerts", async () => {
  await as(U.riley, async (q) => {
    await q.query("insert into notification_preferences (user_id, kind, in_app, email) values ($1, 'plan', false, false)", [U.riley]);
    await become(q, U.morgan);
    await q.query("insert into notification_preferences (user_id, kind, in_app, email) values ($1, 'plan', true, true)", [U.morgan]);
    await become(q, U.admin);
    await q.query("select publish_plan($1)", [WREN_PLAN]);
    await become(q, U.riley);
    assert.equal(await n(q, "select count(*) n from notifications where kind = 'plan'"), 0, "Riley switched these off");
    const held = await asOwner<{ status: string }>(q, "select e.status from notification_emails e where e.user_id = $1", [U.morgan]);
    assert.deepEqual(held.map((r) => r.status), ["held"], "Morgan's email is held, never sent");
    assert.ok(await blocked(q, "select count(*) n from notification_emails"), "families can't read the outbox at all");

    // Tomorrow's activity, once only; and from Friday, a check-in nudge for adults who log notes.
    await asOwner(q, "update plan_items set scheduled_on = '2026-12-02' where id = '00000000-0000-4000-8000-000000000401'");
    await become(q, U.sam);
    assert.equal((await q.query<{ n: number }>("select refresh_my_reminders('2026-12-01') n")).rows[0].n, 1);
    await q.query("select refresh_my_reminders('2026-12-01')");
    assert.equal(await n(q, "select count(*) n from notifications where kind = 'upcoming'"), 1);
    await q.query("select refresh_my_reminders('2026-12-04')");
    assert.equal(await n(q, "select count(*) n from notifications where kind = 'checkin'"), 1);
    await become(q, U.ada);
    assert.equal((await q.query<{ n: number }>("select refresh_my_reminders('2026-12-04') n")).rows[0].n, 0, "Ada sees photos only");

    // A recovery-code sign-in alerts the other owners and admins.
    await asOwner(q, "insert into audit_log (actor_id, action, entity, entity_id) values ($1::uuid, 'recover', 'mfa', $2)", [U.educator, U.educator]);
    await become(q, U.admin);
    assert.ok((await vals(q, "select title v from notifications where kind = 'admin'")).some((t) => /used a recovery code/.test(t)));
  });
});

// ---------- Account recovery ----------
test("account recovery: two different assigned admins; the old account loses access", async () => {
  await as(U.admin, async (q) => {
    await asOwner(q, "update staff_members set role = 'admin' where user_id = $1", [U.educator]);
    await refuses(q, "select open_account_recovery($1, $2, 'dana.new@test.invalid', 'Called back on the number we have on file.')", [U.dana, BROOK], /assigned admin/);
    await refuses(q, "select open_account_recovery($1, $2, 'x@test.invalid', 'Called back on the number we have on file.')", [U.sam, FERN], /not on this family account/);
    const r = (await q.query<{ id: string }>("select open_account_recovery($1, $2, 'riley.new@test.invalid', 'Video call; matched the details on the enrollment form.') id",
      [U.riley, FERN])).rows[0].id;
    await refuses(q, "select approve_account_recovery($1)", [r], /different admin/);
    await become(q, U.morgan);
    await refuses(q, "select approve_account_recovery($1)", [r], /assigned admin/);
    assert.equal(await n(q, "select count(*) n from account_recoveries"), 0, "families can't see recovery cases");
    await become(q, U.educator);
    const out = (await q.query<{ o: { kind: string; email: string; child_ids: string[] } }>("select approve_account_recovery($1) o", [r])).rows[0].o;
    assert.equal(out.kind, "co_guardian");
    assert.equal(out.email, "riley.new@test.invalid");
    assert.deepEqual([...out.child_ids].sort(), [C.juniper, C.wren].sort());
    await refuses(q, "select approve_account_recovery($1)", [r], /closed/);
    // Access comes back only through a fresh invitation to the new address.
    await q.query("select create_invitation($1, $2, 'co_guardian', $3::uuid[], $4, 'parent')", [FERN, out.email, out.child_ids, "r".repeat(48)]);
    await become(q, U.riley);
    for (const t of ["children", "families", "weekly_plans", "documents", "message_threads", "form_requests"]) {
      assert.equal(await n(q, `select count(*) n from ${t}`), 0, t);
    }
  });
});

// ---------- Public inquiries ----------
test("inquiries: control characters stripped, links flagged; a burst is flagged, not refused", async () => {
  await db.transaction(async (q) => {
    const idq = (await q.query<{ id: string }>("select submit_inquiry($1, $2, 'Ages: 3', '', $3, '', true) id",
      ["Skye", "  SKYE.TEST@Test.Invalid ", "See http://a.example and http://b.example now"])).rows[0].id;
    const [row] = (await q.query<{ parent_name: string; email: string; flagged: string | null }>("select parent_name, email, flagged from inquiries where id = $1", [idq])).rows;
    assert.deepEqual(row, { parent_name: "Skye", email: "skye.test@test.invalid", flagged: "The message contains several links." });
    await q.query(`insert into inquiries (parent_name, email, contact_consent) select 'Fictional ' || g, 'f' || g || '@test.invalid', true from generate_series(1, 40) g`);
    // Directive 006: a real family arriving during a burst still gets through.
    const late = (await q.query<{ id: string }>("select submit_inquiry('Late', 'late@test.invalid', '', '', '', '', true) id")).rows[0].id;
    assert.match((await q.query<{ f: string }>("select flagged f from inquiries where id = $1", [late])).rows[0].f, /unusual burst/);
    await q.query(`insert into inquiries (parent_name, email, contact_consent) select 'Flood ' || g, 'x' || g || '@test.invalid', true from generate_series(1, 300) g`);
    await refuses(q, "select submit_inquiry('Too late', 'later@test.invalid', '', '', '', '', true)", [], /too many inquiries/);
    await q.rollback();
  });
});

// ---------- Operations ----------
test("operations: technical administration is separate from family records", async () => {
  await as(U.tech, async (q) => {
    assert.ok((await q.query("select ops_health() h")).rows.length === 1);
    await refuses(q, "select ops_center()", [], /admins only/);
    for (const t of ["families", "children", "documents", "message_threads", "weekly_plans", "form_requests", "highlights"]) {
      assert.equal(await n(q, `select count(*) n from ${t}`), 0, t);
    }
    await become(q, U.morgan);
    const sr = (await q.query<{ id: string }>("insert into support_requests (category, summary, details) values ('sign_in', 'My code never arrives', 'Fictional') returning id")).rows[0].id;
    assert.ok(await blocked(q, "update support_requests set status = 'resolved' where id = $1", [sr]));
    await become(q, U.riley);
    assert.equal(await n(q, "select count(*) n from support_requests"), 0, "requests are private to the person who sent them");
    await become(q, U.tech);
    assert.ok((await vals(q, "select title v from notifications")).some((t) => t.includes("My code never arrives")));
    await q.query("select update_support_request($1, 'resolved', 'Fictional fix')", [sr]);
    await become(q, U.educator);
    await refuses(q, "select ops_health()", [], /admins only/);
  });
});

test("operations: the founders' counts carry no children's names", async () => {
  await as(U.admin, async (q) => {
    await q.query("insert into planning_time (family_id, child_id, minutes, note) values ($1, $2, 45, 'Fictional planning')", [FERN, C.juniper]);
    await become(q, U.dana);
    assert.ok(await blocked(q, "insert into planning_time (family_id, minutes) values ($1, 10)", [FERN]));
    await become(q, U.admin);
    const o = (await q.query<{ o: Record<string, unknown> }>("select ops_center() o")).rows[0].o;
    const text = JSON.stringify(o);
    for (const child of ["Juniper", "Wren", "Bramble", "Otis"]) assert.ok(!text.includes(child), child);
    for (const k of ["pipeline", "memberships", "forms", "feedback", "content", "staff", "workload", "support_open", "billing_30d"]) assert.ok(k in o, k);
    const content = o.content as { collection: string; sample: number }[];
    assert.ok(content.find((c) => c.collection === "around_the_table")!.sample >= 8);
    assert.ok((o.staff as { name: string; technical: boolean }[]).some((s) => s.name === "Test Technical Admin" && s.technical));
    await become(q, U.educator);
    await refuses(q, "select ops_center()", [], /admins only/);
  });
});

test("directive 005 functions are closed to signed-out visitors; server-only ones to everyone", async () => {
  const fns = ["mark_notifications_read", "refresh_my_reminders", "open_account_recovery", "approve_account_recovery", "request_cancellation",
    "record_test_billing_event", "publish_resource", "approve_resource", "remove_highlight", "attach_highlights", "ops_center", "notify",
    "apply_billing_event", "release_form_assignments", "notify_admins"];
  const anon = (await db.query<{ v: string }>(
    `select p.proname v from pg_proc p join pg_namespace s on s.oid = p.pronamespace
     where s.nspname = 'public' and p.proname = any($1) and has_function_privilege('anon', p.oid, 'execute')`, [fns])).rows;
  assert.deepEqual(anon, []);
  const auth = (await db.query<{ v: string }>(
    `select p.proname v from pg_proc p join pg_namespace s on s.oid = p.pronamespace
     where s.nspname = 'public' and p.proname = any($1) and has_function_privilege('authenticated', p.oid, 'execute') order by 1`,
    [["notify", "notify_admins", "notify_family_staff", "apply_billing_event", "release_form_assignments", "plan_viewers", "form_answerers"]])).rows;
  assert.deepEqual(auth, []);
  const tables = (await db.query<{ v: string }>(
    `select distinct table_name v from information_schema.role_table_grants where grantee = 'anon' and table_schema = 'public'`)).rows;
  assert.deepEqual(tables, []);
});
