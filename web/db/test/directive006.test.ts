/*
  Directive 006: operational readiness. Draft-file clean-up, production
  guards, content approval, data deletion of the newer records, account
  recovery ending sessions, and onboarding progress. Fictional records only.
  Run: npm run test:db
*/
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { openTestDb, type TestDb } from "./harness.ts";
import { withUser, type Queryable } from "../../lib/db/withUser.ts";

const id = (s: string) => `00000000-0000-4000-8000-0000000000${s}`;
const U = { admin: id("a1"), educator: id("a2"), tech: id("a3"), morgan: id("b1"), riley: id("b2"), sam: id("b3"), dana: id("d1") };
const C = { juniper: id("c1"), otis: id("c3") };
const FERN = id("f1");
const BROOK = id("f2");
const ALLERGY_TPL = "00000000-0000-4000-8000-000000000602";
const STAFF = new Set([U.admin, U.educator, U.tech]);

let db: TestDb;
before(async () => { db = await openTestDb(); });
after(() => db.close());

type Q = Queryable & { rollback(): Promise<void> };
async function as<R>(user: string, fn: (q: Queryable) => Promise<R>): Promise<R> {
  let out!: R;
  await withUser(db, user, async (q) => { out = await fn(q); await (q as Q).rollback(); }, { aal: STAFF.has(user) ? "aal2" : "aal1" })
    .catch((e) => { if (!/rollback/i.test(String(e?.message))) throw e; });
  return out;
}
async function become(q: Queryable, user: string) {
  await q.query("select set_config('request.jwt.claims', $1, true)",
    [JSON.stringify({ sub: user, role: "authenticated", aal: STAFF.has(user) ? "aal2" : "aal1" })]);
}
async function asOwner<T = Record<string, unknown>>(q: Queryable, sql: string, params: unknown[] = []) {
  await q.query("reset role");
  try { return (await q.query<T>(sql, params)).rows; } finally { await q.query("set local role authenticated"); }
}
const n = async (q: Queryable, sql: string, params: unknown[] = []) => Number((await q.query<{ n: string }>(sql, params)).rows[0].n);
async function refuses(q: Queryable, sql: string, params: unknown[], re: RegExp) {
  await q.query("savepoint r");
  try { await q.query(sql, params); } catch (e) {
    await q.query("rollback to savepoint r");
    assert.match(String((e as Error).message), re);
    return;
  }
  await q.query("release savepoint r");
  assert.fail(`expected ${re} from: ${sql}`);
}
const fileForm = (q: Queryable) => asOwner<{ id: string }>(q,
  `insert into form_requests (template_id, template_version, family_id, child_id, title, description, fields, requires_signature, requested_by)
   values ($1, 1, $2, $3, 'Immunisation record', '', '[{"key": "record", "label": "Upload the record", "type": "file", "required": true}]', false, $4) returning id`,
  [ALLERGY_TPL, FERN, C.juniper, U.admin]).then((r) => r[0].id);
const attach = async (q: Queryable, req: string) => {
  const doc = randomUUID();
  await q.query("select attach_form_file($1, $2, $3, 'record.pdf', 'application/pdf')", [req, doc, `${FERN}/${C.juniper}/${doc}.pdf`]);
  return doc;
};

test("draft files: a file replaced before sending is deleted at once, and only the uploader's", async () => {
  await as(U.morgan, async (q) => {
    const req = await fileForm(q);
    const first = await attach(q, req);
    await q.query("select save_form_draft($1, $2)", [req, JSON.stringify({ record: first })]);
    assert.deepEqual((await q.query("select discard_replaced_form_files($1)", [req])).rows, [], "the file in use stays");
    await become(q, U.riley);
    const rileys = await attach(q, req);
    await become(q, U.morgan);
    const second = await attach(q, req);
    await q.query("select save_form_draft($1, $2)", [req, JSON.stringify({ record: second })]);
    const gone = (await q.query<{ p: string }>("select discard_replaced_form_files($1) p", [req])).rows.map((r) => r.p);
    assert.deepEqual(gone, [`${FERN}/${C.juniper}/${first}.pdf`]);
    const left = await asOwner<{ id: string }>(q, "select id from documents where form_request_id = $1 order by id", [req]);
    assert.deepEqual(left.map((r) => r.id).sort(), [rileys, second].sort(), "Riley's own file is not Morgan's to delete");
  });
});

test("draft files: the clean-up removes old unsent files no draft uses; families and educators can't run it", async () => {
  await as(U.morgan, async (q) => {
    const req = await fileForm(q);
    const used = await attach(q, req);
    const abandoned = await attach(q, req);
    const fresh = await attach(q, req);
    await q.query("select save_form_draft($1, $2)", [req, JSON.stringify({ record: used })]);
    await asOwner(q, "update documents set created_at = now() - interval '3 days' where id = any($1::uuid[])", [[used, abandoned]]);
    await refuses(q, "select cleanup_abandoned_form_files()", [], /technical staff only/);
    await become(q, U.educator);
    await refuses(q, "select cleanup_abandoned_form_files()", [], /technical staff only/);
    await become(q, U.tech);
    await refuses(q, "select cleanup_abandoned_form_files('5 minutes')", [], /an hour of grace/);
    const gone = (await q.query<{ p: string }>("select cleanup_abandoned_form_files() p")).rows.map((r) => r.p);
    assert.ok(gone.includes(`${FERN}/${C.juniper}/${abandoned}.pdf`));
    assert.ok(!gone.some((p) => p.includes(used) || p.includes(fresh)), "a file the draft uses, and a new one, stay");
    // Submitted files are never touched.
    await become(q, U.morgan);
    await q.query("select submit_form($1, $2, null)", [req, JSON.stringify({ record: used })]);
    await become(q, U.tech);
    await asOwner(q, "update documents set created_at = now() - interval '30 days' where id = $1", [used]);
    assert.ok(!(await q.query<{ p: string }>("select cleanup_abandoned_form_files() p")).rows.some((r) => r.p.includes(used)));
  });
});

test("production guards: no sample content and no fictional accounts in a database marked production", async () => {
  await as(U.admin, async (q) => {
    const before = (await q.query<{ r: Record<string, number | boolean> }>("select production_readiness() r")).rows[0].r;
    assert.equal(before.production, false);
    assert.ok(Number(before.fictional_accounts) > 0 && Number(before.sample_resources) > 0 && Number(before.sample_forms) > 0);
    await asOwner(q, "create schema if not exists ve_ops");
    await asOwner(q, "create table if not exists ve_ops.environment (name text)");
    await asOwner(q, "delete from ve_ops.environment");
    await asOwner(q, "insert into ve_ops.environment (name) values ('production')");
    assert.equal((await q.query<{ r: { production: boolean } }>("select production_readiness() r")).rows[0].r.production, true);
    await refuses(q, "insert into master_resources (kind, collection, sample, title, age_min, age_max, body) values ('activity', 'on_the_go', true, 'Sample idea', 2, 4, '{}')", [], /sample content/);
    await refuses(q, "insert into form_templates (title, description, scope, fields, requires_signature, status, created_by, sample) values ('Sample form', '', 'family', '[{\"key\": \"a\", \"label\": \"A question\", \"type\": \"text\"}]', false, 'draft', $1, true)", [U.admin], /sample content/);
    const fake = await db.accounts.create(`prod-check-${Date.now()}@test.invalid`, { tx: q });
    await refuses(q, "insert into profiles (id, display_name) values ($1, 'Fictional')", [fake], /fictional test accounts/);
    await refuses(q, "select record_test_billing_event($1, 'payment_failed')", [FERN], /not allowed in production/);
    // Owners' own (non-sample) content is fine.
    await q.query("insert into master_resources (kind, collection, title, age_min, age_max, body) values ('activity', 'on_the_go', 'Our idea', 2, 4, '{}')");
  });
});

test("content review: only owners and admins approve forms or archive every remaining sample", async () => {
  await as(U.educator, async (q) => {
    await refuses(q, "select approve_form_template($1)", [ALLERGY_TPL], /owner or admin/);
    await refuses(q, "select archive_remaining_samples()", [], /owner or admin/);
    await become(q, U.admin);
    await q.query("select approve_form_template($1)", [ALLERGY_TPL]);
    assert.equal(await n(q, "select count(*) n from form_templates where id = $1 and not sample", [ALLERGY_TPL]), 1);
    const archived = (await q.query<{ n: number }>("select archive_remaining_samples() n")).rows[0].n;
    assert.ok(archived >= 20, String(archived));
    assert.equal(await n(q, "select count(*) n from master_resources where sample and status <> 'archived'"), 0);
    await become(q, U.morgan);
    assert.deepEqual((await q.query<{ id: string }>("select id from master_resources where collection = 'around_the_table'")).rows.map((r) => r.id),
      ["00000000-0000-4000-8000-000000000802"], "archived samples leave the portal, except this week's card already in Juniper's published plan");
    assert.equal(await n(q, "select count(*) n from master_resources where id = '00000000-0000-4000-8000-000000000101'"), 1,
      "an activity already in a published plan stays readable to that family");
  });
});

test("deletion: purging a family also removes its highlights, notifications, billing, planning time and recoveries", async () => {
  await as(U.dana, async (q) => {
    await q.query("insert into highlights (child_id, family_id, author_id, kind, body, audience) values ($1, $2, $3, 'win', 'Fictional win', 'circle')", [C.otis, BROOK, U.dana]);
    await asOwner(q, "select apply_billing_event($1, 'evt_purge_1', 'payment_failed', null, null, 900, true)", [BROOK]);
    await q.query("select request_family_deletion($1)", [BROOK]);
    await asOwner(q, "update deletion_requests set purge_after = now() - interval '1 minute' where family_id = $1", [BROOK]);
    await become(q, U.admin);
    await q.query("select assign_staff($1, $2, 'Process deletion request')", [BROOK, U.admin]);
    await q.query("insert into planning_time (family_id, minutes, note) values ($1, 10, 'Fictional')", [BROOK]);
    await q.query("select purge_family($1)", [BROOK]);
    const left = (await asOwner<Record<string, string>>(q,
      `select (select count(*) from highlights where family_id = $1) highlights, (select count(*) from notifications where family_id = $1) notes,
              (select count(*) from billing_events where family_id = $1) billing, (select count(*) from planning_time where family_id = $1) planning,
              (select count(*) from account_recoveries where family_id = $1) recoveries, (select count(*) from children where family_id = $1) children`, [BROOK]))[0];
    assert.deepEqual(Object.values(left).map(Number), [0, 0, 0, 0, 0, 0]);
  });
});

test("account recovery: approval signs the old account out everywhere", async () => {
  await as(U.admin, async (q) => {
    await asOwner(q, "update staff_members set role = 'admin' where user_id = $1", [U.educator]);
    await asOwner(q, "insert into ve_auth.sessions (user_id, token_hash, expires_at) values ($1, $2, now() + interval '1 day')", [U.riley, `h-${randomUUID()}`]);
    const r = (await q.query<{ id: string }>("select open_account_recovery($1, $2, 'riley.new@test.invalid', 'Called back on the number on file (fictional).') id", [U.riley, FERN])).rows[0].id;
    await become(q, U.educator);
    await q.query("select approve_account_recovery($1)", [r]);
    const live = await asOwner<{ n: string }>(q, "select count(*) n from ve_auth.sessions where user_id = $1 and revoked_at is null", [U.riley]);
    assert.equal(Number(live[0].n), 0);
  });
});

test("onboarding: progress is per person, staff only", async () => {
  await as(U.admin, async (q) => {
    await q.query("insert into staff_onboarding (step) values ('families')");
    await become(q, U.educator);
    assert.equal(await n(q, "select count(*) n from staff_onboarding"), 0);
    await become(q, U.morgan);
    await refuses(q, "insert into staff_onboarding (step) values ('families')", [], /row-level security/);
  });
});

test("directive 006 functions: closed to signed-out visitors; production triggers to everyone", async () => {
  const open = (await db.query<{ v: string }>(
    `select p.proname v from pg_proc p join pg_namespace s on s.oid = p.pronamespace
     where s.nspname = 'public' and p.proname = any($1) and has_function_privilege('anon', p.oid, 'execute')`,
    [["discard_replaced_form_files", "cleanup_abandoned_form_files", "approve_form_template", "archive_remaining_samples", "production_readiness"]])).rows;
  assert.deepEqual(open, []);
  const trig = (await db.query<{ v: string }>(
    `select p.proname v from pg_proc p join pg_namespace s on s.oid = p.pronamespace
     where s.nspname = 'public' and p.proname = any($1) and has_function_privilege('authenticated', p.oid, 'execute')`,
    [["refuse_samples_in_production", "refuse_fictional_profiles"]])).rows;
  assert.deepEqual(trig, []);
});
