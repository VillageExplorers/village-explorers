/*
  Messages, Forms & Documents, inquiries and the operations view.
  Fictional records only. Run: npm run test:db
*/
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { openTestDb, type TestDb } from "./harness.ts";
import { withUser, type Queryable } from "../../lib/db/withUser.ts";

const id = (s: string) => `00000000-0000-4000-8000-0000000000${s}`;
const U = { admin: id("a1"), educator: id("a2"), morgan: id("b1"), riley: id("b2"), sam: id("b3"), ada: id("b4"), pat: id("b5"), jordan: id("b7"), dana: id("d1") };
const C = { juniper: id("c1"), wren: id("c2"), otis: id("c3"), bramble: id("c4") };
const FERN = id("f1");
const BROOK = id("f2");
const CIRCLE = "00000000-0000-4000-8000-000000000501";
const PRIVATE = "00000000-0000-4000-8000-000000000502";
const ALLERGY_REQ = "00000000-0000-4000-8000-000000000701";
const EMERGENCY_TPL = "00000000-0000-4000-8000-000000000601";
const STAFF = new Set([U.admin, U.educator]);

let db: TestDb;
before(async () => {
  db = await openTestDb();
});
after(() => db.close());

/** Run as a user and roll back. */
async function as<R>(user: string, fn: (q: Queryable) => Promise<R>, aal?: "aal1" | "aal2"): Promise<R> {
  let out!: R;
  await withUser(db, user, async (q) => {
    out = await fn(q);
    await (q as Queryable & { rollback(): Promise<void> }).rollback();
  }, { aal: aal ?? (STAFF.has(user) ? "aal2" : "aal1") }).catch((e) => {
    if (!/rollback/i.test(String(e?.message))) throw e;
  });
  return out;
}
const vals = async (q: Queryable, sql: string, params: unknown[] = []) =>
  (await q.query<{ v: string }>(sql, params)).rows.map((r) => r.v).sort();
const fails = async (q: Queryable, sql: string, params: unknown[] = []) => {
  try {
    await q.query("savepoint t");
    await q.query(sql, params);
    await q.query("release savepoint t");
    return false;
  } catch {
    await q.query("rollback to savepoint t");
    return true;
  }
};
/** Expect an error without aborting the surrounding transaction. */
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
const threads = (q: Queryable) => vals(q, "select subject v from message_threads");

test("messages: circle threads reach guardians, permitted caregivers and the assigned team only", async () => {
  assert.deepEqual(await as(U.morgan, threads), ["Juniper and the floor map", "Leaf map week", "Quiet starts at home"]);
  assert.deepEqual(await as(U.riley, threads), ["Juniper and the floor map", "Leaf map week", "Quiet starts at home"]);
  assert.deepEqual(await as(U.sam, threads), ["Juniper and the floor map", "Leaf map week"], "Sam sees the circle thread, not the private one");
  assert.deepEqual(await as(U.ada, threads), [], "Ada may not message the team");
  assert.deepEqual(await as(U.jordan, threads), [], "Jordan guards Bramble, not Juniper");
  assert.deepEqual(await as(U.pat, threads), [], "revoked caregiver sees nothing");
  assert.deepEqual(await as(U.dana, threads), [], "other family sees nothing");
  assert.deepEqual(await as(U.admin, threads), ["Juniper and the floor map", "Leaf map week", "Quiet starts at home"]);
  assert.deepEqual(await as(U.admin, threads, "aal1"), [], "staff without MFA see nothing");
  assert.equal((await as(U.sam, (q) => q.query("select body from messages where thread_id = $1", [PRIVATE]))).rows.length, 0);
});

test("messages: people can post only where they can see, and nobody can edit or delete", async () => {
  await as(U.sam, async (q) => {
    await q.query("insert into messages (thread_id, author_id, body) values ($1, $2, 'Thursday works')", [CIRCLE, U.sam]);
    assert.ok(await fails(q, "insert into messages (thread_id, author_id, body) values ($1, $2, 'sneaky')", [PRIVATE, U.sam]));
    assert.ok(await fails(q, "insert into messages (thread_id, author_id, body) values ($1, $2, 'as Morgan')", [CIRCLE, U.morgan]));
    // Caregivers can start a private thread about their child; it is visible to guardians, not other caregivers.
    await q.query("insert into message_threads (family_id, child_id, subject, created_by, audience) values ($1, $2, 'From Sam', $3, 'private')", [FERN, C.juniper, U.sam]);
    assert.ok(await fails(q, "insert into message_threads (family_id, child_id, subject, created_by) values ($1, $2, 'Wren?', $3)", [FERN, C.wren, U.sam]));
    assert.equal((await q.query("update messages set body = 'edited' where thread_id = $1 returning 1", [CIRCLE])).rows.length, 0);
  });
  await assert.rejects(db.query("update messages set body = 'edited'"), /cannot be edited/);
  await assert.rejects(db.query("delete from messages"), /cannot be edited/);
  await as(U.dana, async (q) => {
    assert.ok(await fails(q, "insert into messages (thread_id, author_id, body) values ($1, $2, 'hi')", [CIRCLE, U.dana]));
    assert.ok(await fails(q, "insert into message_threads (family_id, subject, created_by) values ($1, 'hello', $2)", [FERN, U.dana]));
  });
});

test("messages: revoking a caregiver hides threads at once; notifications go only to people who can see", async () => {
  const recipients = async () => (await db.query<{ email: string }>("select email from message_recipients($1, $2)", [CIRCLE, U.admin])).rows.map((r) => r.email).sort();
  assert.deepEqual(await recipients(), [
    "educator@test.villageexplorers.invalid", "morgan.fernhollow@test.invalid", "riley.fernhollow@test.invalid", "sam.nanny@test.invalid",
  ]);
  const priv = (await db.query<{ email: string }>("select email from message_recipients($1, $2)", [PRIVATE, U.morgan])).rows.map((r) => r.email);
  assert.ok(!priv.includes("sam.nanny@test.invalid") && priv.includes("riley.fernhollow@test.invalid"));

  await withUser(db, U.morgan, async (q) => {
    await q.query("select revoke_caregiver($1, $2)", [C.juniper, U.sam]);
    const seen = (await q.query("select 1 from message_threads")).rows.length;
    assert.equal(seen, 3);
    await (q as Queryable & { rollback(): Promise<void> }).rollback();
  }).catch(() => {});
  // In one transaction: revoke, then Sam's next query.
  await withUser(db, U.admin, async (q) => {
    await q.query("select revoke_caregiver($1, $2)", [C.juniper, U.sam]);
    await q.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify({ sub: U.sam, role: "authenticated", aal: "aal1" })]);
    assert.equal((await q.query("select 1 from message_threads")).rows.length, 0, "revoked: no threads on the next query");
    await (q as Queryable & { rollback(): Promise<void> }).rollback();
  }, { aal: "aal2" }).catch(() => {});
});

test("forms: guardians answer, caregivers never see forms, the assigned team reviews", async () => {
  const forms = (q: Queryable) => vals(q, "select title v from form_requests");
  assert.deepEqual(await as(U.morgan, forms), ["Allergies and care notes"]);
  assert.deepEqual(await as(U.riley, forms), ["Allergies and care notes"], "co-guardian of Juniper");
  assert.deepEqual(await as(U.sam, forms), [], "caregivers never see forms");
  assert.deepEqual(await as(U.jordan, forms), []);
  assert.deepEqual(await as(U.dana, forms), []);
  assert.deepEqual(await as(U.admin, forms), ["Allergies and care notes"]);
  assert.deepEqual(await as(U.educator, (q) => vals(q, "select title v from form_templates")), [
    "Allergies and care notes", "Emergency contacts and pickup", "Field trip permission (draft)"]);
  assert.deepEqual(await as(U.morgan, (q) => vals(q, "select title v from form_templates")), [], "families don't browse templates");

  await as(U.morgan, async (q) => {
    await refuses(q, "select submit_form($1, $2, $3)", [ALLERGY_REQ, { medication: "no" }, "Morgan Fernhollow"], /please answer: Allergies/);
    await refuses(q, "select submit_form($1, $2, $3)", [ALLERGY_REQ, { allergies: "None", medication: "no" }, ""], /sign/);
    await refuses(q, "select submit_form($1, $2, $3)", [ALLERGY_REQ, { allergies: "None", medication: "maybe" }, "Morgan F"], /yes or no/);
    await q.query("select submit_form($1, $2, $3)", [ALLERGY_REQ, { allergies: "Tree nuts", medication: "no", extra: "dropped" }, "Morgan Fernhollow"]);
    const r = (await q.query<{ answers: Record<string, string>; status: string }>(
      "select f.answers, r.status from form_responses f join form_requests r on r.id = f.request_id")).rows[0];
    assert.equal(r.status, "submitted");
    assert.deepEqual(r.answers, { allergies: "Tree nuts", medication: "no" }, "only the form's own questions are kept");
    assert.equal((await q.query("update form_responses set answers = '{}' returning 1")).rows.length, 0, "families can't change answers");
    await refuses(q, "select review_form($1, 'accepted', null)", [ALLERGY_REQ], /not found/);
  });
  // Even the database owner can't change answers once given.
  await db.transaction(async (tx) => {
    await tx.query("insert into form_responses (request_id, family_id, answers, submitted_by) values ($1, $2, '{}', $3)", [ALLERGY_REQ, FERN, U.morgan]);
    await assert.rejects(tx.query("update form_responses set answers = '{\"x\": 1}'"), /append-only/);
    await tx.rollback();
  }).catch((e) => {
    if (!/rollback/i.test(String(e?.message))) throw e;
  });
  await as(U.sam, (q) => refuses(q, "select submit_form($1, $2, $3)", [ALLERGY_REQ, { allergies: "x", medication: "no" }, "Sam"], /not found/));
  await as(U.dana, (q) => refuses(q, "select send_form($1, $2, null, null)", [EMERGENCY_TPL, FERN], /not assigned/));
  await as(U.admin, async (q) => {
    await refuses(q, "select send_form($1, $2, $3, null)", [EMERGENCY_TPL, FERN, C.juniper], /whole family/);
    await refuses(q, "select send_form($1, $2, null, null)", [EMERGENCY_TPL, BROOK], /not assigned/);
    const req = (await q.query<{ id: string }>("select send_form($1, $2, null, '2026-12-20') id", [EMERGENCY_TPL, FERN])).rows[0].id;
    assert.ok(req);
    await refuses(q, "select review_form($1, 'returned', '')", [ALLERGY_REQ], /nothing to review|say what/);
  });
});

test("forms: template fields are validated", async () => {
  await as(U.admin, async (q) => {
    assert.ok(await fails(q, `insert into form_templates (title, scope, fields, created_by) values ('Bad', 'family', '[{"key": "Bad Key", "label": "x", "type": "text"}]', $1)`, [U.admin]));
    assert.ok(await fails(q, `insert into form_templates (title, scope, fields, created_by) values ('Bad', 'family', '[{"key": "a", "label": "Aa", "type": "drawing"}]', $1)`, [U.admin]));
    assert.ok(await fails(q, `insert into form_templates (title, scope, fields, created_by) values ('Dup', 'family', '[{"key": "a", "label": "Aa", "type": "text"}, {"key": "a", "label": "Bb", "type": "text"}]', $1)`, [U.admin]));
    await q.query(`insert into form_templates (title, scope, fields, created_by) values ('Good form', 'family', '[{"key": "a", "label": "Aa", "type": "text"}]', $1)`, [U.admin]);
  });
  await as(U.educator, async (q) => {
    assert.ok(await fails(q, `insert into form_templates (title, scope, fields, created_by) values ('Edu', 'family', '[{"key": "a", "label": "Aa", "type": "text"}]', $1)`, [U.educator]), "only owners and admins build forms");
  });
});

test("inquiries: owners and admins only; the website stores them through one narrow function", async () => {
  const names = (q: Queryable) => vals(q, "select parent_name v from inquiries");
  assert.deepEqual(await as(U.admin, names), ["Avery", "Quinn"]);
  assert.deepEqual(await as(U.educator, names), [], "educators don't see inquiries");
  assert.deepEqual(await as(U.morgan, names), []);
  assert.deepEqual(await as(U.admin, names, "aal1"), []);
  await as(U.morgan, async (q) => {
    assert.ok(await fails(q, "select submit_inquiry('x', 'x@test.invalid', '', '', '', '', true)"), "not callable by signed-in families");
    assert.ok(await fails(q, "insert into inquiries (parent_name, email, contact_consent) values ('x', 'x@test.invalid', true)"));
  });
  await assert.rejects(db.query("select submit_inquiry('Robin', 'robin@test.invalid', '', '', '', '', false)"), /consent/);
  await as(U.admin, async (q) => {
    const inq = (await q.query<{ id: string }>("select id from inquiries where parent_name = 'Quinn'")).rows[0].id;
    await q.query("select update_inquiry($1, 'contacted', 'Called on Tuesday')", [inq]);
    await refuses(q, "select convert_inquiry($1, 'Meadowbank family', 'tier_29')", [inq], /approve the inquiry/);
    await q.query("select approve_inquiry($1)", [inq]);
    const fam = (await q.query<{ id: string }>("select convert_inquiry($1, 'Meadowbank family', 'tier_29') id", [inq])).rows[0].id;
    assert.deepEqual(await vals(q, "select status v from inquiries where id = $1", [inq]), ["invited"]);
    assert.equal((await q.query("select 1 from staff_assignments where family_id = $1 and staff_id = $2", [fam, U.admin])).rows.length, 1);
    await refuses(q, "select convert_inquiry($1, 'Again', 'tier_29')", [inq], /already has a family/);
  });
});

test("operations: counts for owners and admins, never names; health checks pass", async () => {
  const s = await as(U.admin, async (q) => (await q.query<{ s: Record<string, unknown> }>("select ops_summary() s")).rows[0].s);
  assert.equal(s.families, 2);
  assert.equal(s.children, 4);
  assert.equal(s.inquiries_new, 2);
  assert.ok(!JSON.stringify(s).match(/Juniper|Fernhollow|@/), "no names or emails in the summary");
  const h = await as(U.admin, async (q) => (await q.query<{ h: Record<string, unknown> }>("select ops_health() h")).rows[0].h);
  assert.deepEqual(h.tables_without_rls, []);
  assert.equal(Number(h.anon_table_grants), 0);
  assert.equal(Number(h.anon_function_grants), 0);
  await as(U.educator, (q) => refuses(q, "select ops_summary()", [], /admins only/));
  await as(U.morgan, (q) => refuses(q, "select ops_health()", [], /admins only/));
  assert.deepEqual(await as(U.educator, (q) => vals(q, "select service v from operating_costs")), []);
  assert.equal((await as(U.admin, (q) => q.query("select service from operating_costs"))).rows.length, 5);
});

test("the anonymous role can't read tables or run functions", async () => {
  await withUser(db, U.morgan, async (q) => {
    await q.query("set local role anon");
    assert.ok(await fails(q, "select 1 from families"));
    assert.ok(await fails(q, "select is_staff()"));
    assert.ok(await fails(q, "select submit_inquiry('x', 'x@test.invalid', '', '', '', '', true)"));
    await (q as Queryable & { rollback(): Promise<void> }).rollback();
  }).catch((e) => {
    if (!/rollback/i.test(String(e?.message))) throw e;
  });
});
