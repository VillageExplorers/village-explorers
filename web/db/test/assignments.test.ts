/*
  Communication Center, Forms & Documents and Family Enrollment, second pass:
  admin-only threads, who-can-read lists, forms assigned to one person,
  drafts, file answers, documents shared with one caregiver, and the
  approve → create → enroll steps. Fictional records only. Run: npm run test:db
*/
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { openTestDb, type TestDb } from "./harness.ts";
import { withUser, type Queryable } from "../../lib/db/withUser.ts";

const id = (s: string) => `00000000-0000-4000-8000-0000000000${s}`;
const U = { admin: id("a1"), educator: id("a2"), morgan: id("b1"), riley: id("b2"), sam: id("b3"), ada: id("b4"), pat: id("b5"), jordan: id("b7"), dana: id("d1") };
const C = { juniper: id("c1"), wren: id("c2"), bramble: id("c4") };
const FERN = id("f1");
const CIRCLE = "00000000-0000-4000-8000-000000000501";
const EMERGENCY_TPL = "00000000-0000-4000-8000-000000000601";
const ALLERGY_TPL = "00000000-0000-4000-8000-000000000602";
const STAFF = new Set([U.admin, U.educator]);

let db: TestDb;
before(async () => {
  db = await openTestDb();
});
after(() => db.close());

type Q = Queryable & { rollback(): Promise<void> };
/** Run as a user and roll everything back. */
async function as<R>(user: string, fn: (q: Queryable) => Promise<R>, aal?: "aal1" | "aal2"): Promise<R> {
  let out!: R;
  await withUser(db, user, async (q) => {
    out = await fn(q);
    await (q as Q).rollback();
  }, { aal: aal ?? (STAFF.has(user) ? "aal2" : "aal1") }).catch((e) => {
    if (!/rollback/i.test(String(e?.message))) throw e;
  });
  return out;
}
/** Switch who is acting inside one transaction (so several people can take turns before it rolls back). */
async function become(q: Queryable, user: string) {
  await q.query("select set_config('request.jwt.claims', $1, true)",
    [JSON.stringify({ sub: user, role: "authenticated", aal: STAFF.has(user) ? "aal2" : "aal1" })]);
}
/** Do something as the database owner (setup only), then return to the authenticated role. */
async function asOwner(q: Queryable, sql: string, params: unknown[] = []) {
  await q.query("reset role");
  await q.query(sql, params);
  await q.query("set local role authenticated");
}
const vals = async (q: Queryable, sql: string, params: unknown[] = []) =>
  (await q.query<{ v: string }>(sql, params)).rows.map((r) => r.v).sort();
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
const newThread = async (q: Queryable, by: string, child: string | null, audience: string, subject: string) => {
  const t = randomUUID();
  await q.query("insert into message_threads (id, family_id, child_id, subject, created_by, audience) values ($1, $2, $3, $4, $5, $6)",
    [t, FERN, child, subject, by, audience]);
  await q.query("insert into messages (thread_id, author_id, body) values ($1, $2, 'Fictional note')", [t, by]);
  return t;
};
const sees = (q: Queryable, thread: string) => q.query("select 1 from message_threads where id = $1", [thread]).then((r) => r.rows.length === 1);

// ---------- Communication Center ----------
test("admin-only threads: the writer and the owners and admins, nobody else", async () => {
  await as(U.morgan, async (q) => {
    const t = await newThread(q, U.morgan, C.juniper, "admins", "A private note for Bianca and Alex");
    const who: Record<string, boolean> = {};
    for (const [name, u] of Object.entries(U)) {
      await become(q, u);
      who[name] = await sees(q, t);
    }
    assert.deepEqual(who, { admin: true, educator: false, morgan: true, riley: false, sam: false, ada: false, pat: false, jordan: false, dana: false });

    // Admins reply; the educator can't post into it.
    await become(q, U.admin);
    await q.query("insert into messages (thread_id, author_id, body) values ($1, $2, 'Thanks, noted')", [t, U.admin]);
    await become(q, U.educator);
    assert.ok(await blocked(q, "insert into messages (thread_id, author_id, body) values ($1, $2, 'x')", [t, U.educator]));
    // Admins may close it even without an assignment rule.
    await become(q, U.admin);
    assert.equal((await q.query("update message_threads set closed_at = now() where id = $1 returning id", [t])).rows.length, 1);
  });
});

test("admin-only threads: a caregiver may write one only while allowed to message the team", async () => {
  await as(U.sam, async (q) => {
    const t = await newThread(q, U.sam, C.juniper, "admins", "Question for the founders");
    await become(q, U.morgan);
    assert.equal(await sees(q, t), false, "not even the guardian sees a caregiver's admin-only note");
    await become(q, U.ada);
    assert.ok(await blocked(q, "insert into message_threads (family_id, child_id, subject, created_by, audience) values ($1, $2, 'Hello there', $3, 'admins')",
      [FERN, C.juniper, U.ada]), "Ada may not message the team");
    // Morgan turns Sam's messaging off: the thread disappears for Sam at once.
    await become(q, U.morgan);
    await q.query("update child_caregivers set can_message_team = false where child_id = $1 and user_id = $2", [C.juniper, U.sam]);
    await become(q, U.sam);
    assert.equal(await sees(q, t), false);
    await become(q, U.admin);
    assert.equal(await sees(q, t), true, "the admins keep the record");
  });
});

test("recipient lists: who can read a thread, and email goes only to them", async () => {
  const people = (q: Queryable, t: string) => q.query<{ name: string; role: string }>("select name, role from thread_people($1)", [t]).then((r) => r.rows);
  const circle = await as(U.morgan, (q) => people(q, CIRCLE));
  assert.deepEqual(circle.map((p) => p.name).sort(),
    ["Morgan Fernhollow", "Riley Fernhollow", "Sam (nanny)", "Test Admin", "Test Educator"]);
  assert.equal(circle.find((p) => p.name === "Sam (nanny)")?.role, "Nanny");
  assert.equal(circle.find((p) => p.name === "Test Educator")?.role, "Village Explorers educator");
  assert.ok(!circle.some((p) => /Ada|Pat|Jordan|Dana/.test(p.name)), "no one without access is listed");
  assert.deepEqual(await as(U.dana, (q) => people(q, CIRCLE)), [], "outsiders learn nothing");
  assert.deepEqual(await as(U.ada, (q) => people(q, CIRCLE)), []);

  await as(U.morgan, async (q) => {
    const t = await newThread(q, U.morgan, null, "admins", "Family-wide admin note");
    assert.deepEqual((await people(q, t)).map((p) => p.name).sort(), ["Alex (preview)", "Bianca (preview)", "Morgan Fernhollow", "Test Admin"],
      "owners and admins, not the educator or technical staff");
    await q.query("reset role");
    const mail = (await q.query<{ email: string }>("select email from message_recipients($1, $2)", [t, U.morgan])).rows;
    await q.query("set local role authenticated");
    assert.deepEqual(mail.map((m) => m.email.split("@")[0]).sort(), ["admin", "alex", "bianca"], "only owners and admins are emailed");
    assert.ok(!(await vals(q, "select proname v from pg_proc where proname = 'thread_candidates' and has_function_privilege('authenticated', oid, 'execute')")).length,
      "the candidate list is server-only");
  });
});

// ---------- Forms & Documents ----------
test("assigned forms: only the assignee answers; guardians keep sight; others see nothing", async () => {
  await as(U.admin, async (q) => {
    await refuses(q, "select send_form($1, $2, $3, null, $4)", [ALLERGY_TPL, FERN, C.juniper, U.dana], /can't answer forms/);
    await refuses(q, "select send_form($1, $2, $3, null, $4)", [ALLERGY_TPL, FERN, C.juniper, U.pat], /can't answer forms/);
    await refuses(q, "select send_form($1, $2, null, null, $3)", [EMERGENCY_TPL, FERN, U.sam], /can't answer forms for this family/);
    const req = (await q.query<{ id: string }>("select send_form($1, $2, $3, null, $4) id", [ALLERGY_TPL, FERN, C.juniper, U.sam])).rows[0].id;
    const visible = async (u: string) => {
      await become(q, u);
      return (await q.query("select 1 from form_requests where id = $1", [req])).rows.length === 1;
    };
    assert.deepEqual(
      { sam: await visible(U.sam), morgan: await visible(U.morgan), riley: await visible(U.riley), ada: await visible(U.ada), jordan: await visible(U.jordan), dana: await visible(U.dana) },
      { sam: true, morgan: true, riley: true, ada: false, jordan: false, dana: false });

    await become(q, U.morgan);
    await refuses(q, "select submit_form($1, $2, $3)", [req, { allergies: "None", medication: "no" }, "Morgan Fernhollow"], /form not found/);
    await become(q, U.sam);
    await q.query("select submit_form($1, $2, $3)", [req, { allergies: "None known (fictional)", medication: "no" }, "Sam Test"]);
    assert.deepEqual(await vals(q, "select status v from form_requests where id = $1", [req]), ["submitted"]);

    // Revoking Sam ends the assignment's access immediately.
    await become(q, U.admin);
    await q.query("select review_form($1, 'returned', 'Please add the doctor review date')", [req]);
    await become(q, U.morgan);
    await q.query("update child_caregivers set status = 'revoked', revoked_at = now() where child_id = $1 and user_id = $2", [C.juniper, U.sam]);
    await become(q, U.sam);
    assert.equal((await q.query("select 1 from form_requests where id = $1", [req])).rows.length, 0);
    await refuses(q, "select save_form_draft($1, $2)", [req, { allergies: "x" }], /form not found/);
  });
});

test("drafts: saved privately, shared by whoever may answer, cleared on submit; revision-required stays visible", async () => {
  await as(U.admin, async (q) => {
    const req = (await q.query<{ id: string }>("select send_form($1, $2, $3, null) id", [ALLERGY_TPL, FERN, C.juniper])).rows[0].id;
    await become(q, U.morgan);
    await q.query("select save_form_draft($1, $2)", [req, { allergies: "Half written", unknown_key: "dropped" }]);
    assert.deepEqual(await vals(q, "select status v from form_requests where id = $1", [req]), ["draft"]);
    assert.deepEqual((await q.query("select answers from form_drafts where request_id = $1", [req])).rows[0].answers, { allergies: "Half written" });
    await become(q, U.riley);
    assert.equal((await q.query("select 1 from form_drafts where request_id = $1", [req])).rows.length, 1, "the other guardian can pick it up");
    await become(q, U.admin);
    assert.equal((await q.query("select 1 from form_drafts where request_id = $1", [req])).rows.length, 0, "the team doesn't see drafts");
    await become(q, U.sam);
    assert.equal((await q.query("select 1 from form_drafts where request_id = $1", [req])).rows.length, 0);
    await become(q, U.morgan);
    // Drafts change only through save_form_draft(): a direct update matches no rows.
    await blocked(q, "update form_drafts set answers = '{}' where request_id = $1", [req]);
    const kept = (await q.query<{ answers: Record<string, string> }>("select answers from form_drafts where request_id = $1", [req])).rows[0];
    assert.equal(kept.answers.allergies, "Half written");

    await q.query("select submit_form($1, $2, $3)", [req, { allergies: "Tree nuts (fictional)", medication: "no" }, "Morgan Fernhollow"]);
    assert.equal((await q.query("select 1 from form_drafts where request_id = $1", [req])).rows.length, 0, "draft cleared");
    await refuses(q, "select save_form_draft($1, $2)", [req, { allergies: "x" }], /not waiting/);

    await become(q, U.admin);
    await q.query("select review_form($1, 'returned', 'Add the medication answer detail')", [req]);
    await become(q, U.morgan);
    await q.query("select save_form_draft($1, $2)", [req, { allergies: "Tree nuts, mild" }]);
    assert.deepEqual(await vals(q, "select status v from form_requests where id = $1", [req]), ["returned"], "still shows revision required");
    await q.query("select submit_form($1, $2, $3)", [req, { allergies: "Tree nuts, mild", medication: "no" }, "Morgan Fernhollow"]);
    await become(q, U.admin);
    await q.query("select review_form($1, 'accepted', null)", [req]);
    assert.equal((await q.query("select count(*)::int n from form_responses where request_id = $1", [req])).rows[0].n, 2, "every version is kept");
  });
});

test("file answers: attached only by the person answering, private to the form", async () => {
  await as(U.admin, async (q) => {
    const tpl = randomUUID();
    await q.query(
      `insert into form_templates (id, title, scope, fields, requires_signature, status, created_by)
       values ($1, 'Immunisation record upload', 'child', $2::jsonb, false, 'published', $3)`,
      [tpl, JSON.stringify([{ key: "record", label: "Upload the record", type: "file", required: true }]), U.admin]);
    const req = (await q.query<{ id: string }>("select send_form($1, $2, $3, null, $4) id", [tpl, FERN, C.juniper, U.sam])).rows[0].id;
    const doc = randomUUID();

    await become(q, U.ada);
    await refuses(q, "select attach_form_file($1, $2, $3, 'x.pdf', 'application/pdf')", [req, randomUUID(), `${FERN}/forms/${randomUUID()}.pdf`], /form not found/);
    await become(q, U.sam);
    await refuses(q, "select attach_form_file($1, $2, $3, 'x.exe', 'application/x-msdownload')", [req, randomUUID(), `${FERN}/forms/x.exe`], /not allowed/);
    assert.ok(await blocked(q,
      `insert into documents (family_id, child_id, kind, storage_path, filename, content_type, uploaded_by, form_request_id)
       values ($1, $2, 'family_document', 'p', 'f', 'application/pdf', $3, $4)`, [FERN, C.juniper, U.sam, req]), "form files go through attach_form_file only");
    await q.query("select attach_form_file($1, $2, $3, 'record.pdf', 'application/pdf')", [req, doc, `${FERN}/forms/${req}/${doc}.pdf`]);
    await refuses(q, "select submit_form($1, $2, null)", [req, { record: randomUUID() }], /please answer: Upload the record/);
    await q.query("select submit_form($1, $2, null)", [req, { record: doc }]);

    const canRead = async (u: string) => {
      await become(q, u);
      return (await q.query("select 1 from documents where id = $1", [doc])).rows.length === 1;
    };
    assert.deepEqual(
      { sam: await canRead(U.sam), morgan: await canRead(U.morgan), admin: await canRead(U.admin), educator: await canRead(U.educator), ada: await canRead(U.ada), jordan: await canRead(U.jordan), dana: await canRead(U.dana) },
      { sam: true, morgan: true, admin: true, educator: true, ada: false, jordan: false, dana: false });
  });
});

test("documents shared with one named caregiver", async () => {
  await as(U.admin, async (q) => {
    const doc = randomUUID();
    await q.query(
      `insert into documents (id, family_id, child_id, kind, storage_path, filename, content_type, uploaded_by, shared_with_user)
       values ($1, $2, $3, 'learning_packet', $4, 'packet.pdf', 'application/pdf', $5, $6)`,
      [doc, FERN, C.juniper, `${FERN}/${C.juniper}/${doc}.pdf`, U.admin, U.ada]);
    const canRead = async (u: string) => {
      await become(q, u);
      return (await q.query("select 1 from documents where id = $1", [doc])).rows.length === 1;
    };
    assert.deepEqual({ ada: await canRead(U.ada), sam: await canRead(U.sam), morgan: await canRead(U.morgan), dana: await canRead(U.dana) },
      { ada: true, sam: false, morgan: true, dana: false });
    // Families can't name an individual recipient themselves (the team decides).
    await become(q, U.morgan);
    assert.ok(await blocked(q,
      `insert into documents (family_id, child_id, kind, storage_path, filename, content_type, uploaded_by, shared_with_user)
       values ($1, $2, 'family_document', $3, 'f.pdf', 'application/pdf', $4, $5)`, [FERN, C.juniper, `${FERN}/x/${randomUUID()}.pdf`, U.morgan, U.ada]));
  });
});

// ---------- Family Enrollment ----------
test("enrollment: approve, create the account, then enroll once the family has joined", async () => {
  await as(U.admin, async (q) => {
    const inq = (await q.query<{ id: string }>("select id from inquiries where parent_name = 'Avery'")).rows[0].id;
    await refuses(q, "select update_inquiry($1, 'approved', null)", [inq], /enrollment steps/);
    await refuses(q, "select complete_enrollment($1)", [inq], /create the family account first/);
    await become(q, U.educator);
    await refuses(q, "select approve_inquiry($1)", [inq], /admins only/);
    await become(q, U.admin);
    await q.query("select approve_inquiry($1)", [inq]);
    await refuses(q, "select approve_inquiry($1)", [inq], /only a new or contacted/);
    const fam = (await q.query<{ id: string }>("select convert_inquiry($1, 'Stonebridge family', 'tier_9') id", [inq])).rows[0].id;
    let p = (await q.query<{ p: Record<string, unknown> }>("select enrollment_progress($1) p", [inq])).rows[0].p;
    assert.deepEqual(p, { approved: true, family_created: true, account_holder_joined: false, invitation_pending: false, children: 0, children_without_guardian: 0, profiles_started: 0, caregivers: 0, caregiver_invitations: 0 });
    await refuses(q, "select complete_enrollment($1)", [inq], /hasn't accepted/);
    await refuses(q, "select update_inquiry($1, 'contacted', null)", [inq], /already has an account/);

    // The account holder joins (simulated) and the team adds a child with a first learning profile.
    const avery = await db.accounts.create("avery.stonebridge@test.invalid", { tx: q });
    await asOwner(q, "insert into profiles (id, display_name) values ($1, 'Avery Stonebridge') on conflict (id) do nothing", [avery]);
    await asOwner(q, "insert into family_members (family_id, user_id, role) values ($1, $2, 'account_holder')", [fam, avery]);
    await refuses(q, "select complete_enrollment($1)", [inq], /at least one child/);
    const child = randomUUID();
    await q.query("insert into children (id, family_id, first_name) values ($1, $2, 'Rowan')", [child, fam]);
    await q.query("insert into learning_profiles (child_id, interests, goals) values ($1, '{bugs}', '{counting to ten}')", [child]);
    await refuses(q, "select complete_enrollment($1)", [inq], /needs a parent or guardian/);
    await q.query("insert into child_guardians (child_id, user_id, relationship, can_manage_caregivers) values ($1, $2, 'parent', true)", [child, avery]);
    p = (await q.query<{ p: Record<string, unknown> }>("select enrollment_progress($1) p", [inq])).rows[0].p;
    assert.equal(p.children_without_guardian, 0);
    assert.equal(p.account_holder_joined, true);
    assert.equal(p.children, 1);
    assert.equal(p.profiles_started, 1);
    await q.query("select complete_enrollment($1)", [inq]);
    assert.deepEqual(await vals(q, "select status v from inquiries where id = $1", [inq]), ["enrolled"]);
    assert.deepEqual(await vals(q, "select action v from audit_log where entity = 'inquiries' and entity_id = $1", [inq]), ["approve", "convert", "enroll"]);
  });
});

test("the new functions are closed to signed-out visitors", async () => {
  const names = ["may_message_about", "thread_people", "thread_candidates", "message_recipients", "can_answer_form", "send_form",
    "attach_form_file", "clean_answers", "save_form_draft", "submit_form", "approve_inquiry", "convert_inquiry",
    "enrollment_progress", "complete_enrollment", "update_inquiry"];
  const open = (await db.query<{ v: string }>(
    `select p.proname v from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public' and p.proname = any($1) and has_function_privilege('anon', p.oid, 'execute')`, [names])).rows.map((r) => r.v);
  assert.deepEqual(open, []);
});
