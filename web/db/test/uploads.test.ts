/*
  Uploads that arrive in parts (migration 0011), the wider list of file types,
  and forms with choices, headings and notes. Fictional records only.
*/
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { openTestDb, type TestDb } from "./harness.ts";
import { withUser, type Queryable } from "../../lib/db/withUser.ts";

const id = (s: string) => `00000000-0000-4000-8000-0000000000${s}`;
const U = { admin: id("a1"), morgan: id("b1"), sam: id("b3") };
const FERN = id("f1");
const PART = 1048576;

let db: TestDb;
before(async () => { db = await openTestDb(); });
after(() => db.close());

type Q = Queryable & { rollback(): Promise<void> };
async function as(user: string, fn: (q: Queryable) => Promise<void>) {
  await withUser(db, user, async (q) => { await fn(q); await (q as Q).rollback(); }, { aal: user === U.admin ? "aal2" : "aal1" })
    .catch((e) => { if (!/rollback/i.test(String(e?.message))) throw e; });
}
const become = (q: Queryable, user: string) => q.query("select set_config('request.jwt.claims', $1, true)",
  [JSON.stringify({ sub: user, role: "authenticated", aal: user === U.admin ? "aal2" : "aal1" })]);
async function refuses(q: Queryable, sql: string, params: unknown[], re: RegExp) {
  await q.query("savepoint r");
  try { await q.query(sql, params); } catch (e) {
    await q.query("rollback to savepoint r");
    assert.match(String((e as Error).message), re);
    return;
  }
  assert.fail(`expected ${re} from: ${sql}`);
}
const start = async (q: Queryable, name: string, size: number) => (await q.query<{ id: string }>("select start_upload($1, $2) id", [name, size])).rows[0].id;
const PUT = "select put_upload_part($1, $2, $3)";

test("parts can arrive out of order and twice, and come back whole", async () => {
  await as(U.morgan, async (q) => {
    const up = await start(q, "plan.pdf", PART + 3);
    await q.query(PUT, [up, 1, Buffer.from([7, 8, 9])]);
    await q.query(PUT, [up, 0, Buffer.alloc(PART, 1)]);
    await q.query(PUT, [up, 1, Buffer.from([4, 5, 6])]);
    const parts = (await q.query<{ bytes: Uint8Array }>("select bytes from upload_parts where upload_id = $1 order by n", [up])).rows;
    assert.deepEqual(parts.map((p) => p.bytes.length), [PART, 3]);
    assert.deepEqual([...parts[1].bytes], [4, 5, 6]);
  });
});

test("a cut-short part, a part past the end, and oversized files are refused", async () => {
  await as(U.morgan, async (q) => {
    const up = await start(q, "plan.pdf", PART + 3);
    await refuses(q, PUT, [up, 0, Buffer.alloc(PART - 1)], /does not fit/);
    await refuses(q, PUT, [up, 1, Buffer.alloc(4)], /does not fit/);
    await refuses(q, PUT, [up, 2, Buffer.alloc(1)], /does not fit/);
    await refuses(q, PUT, [up, -1, Buffer.alloc(PART)], /does not fit/);
    await refuses(q, "select start_upload('big.pdf', 20971521)", [], /check constraint/);
  });
});

test("nobody, the team included, can see, add to or remove somebody else's upload", async () => {
  await as(U.morgan, async (q) => {
    const up = await start(q, "private.pdf", 3);
    await q.query(PUT, [up, 0, Buffer.from([1, 2, 3])]);
    for (const other of [U.sam, U.admin]) {
      await become(q, other);
      assert.equal((await q.query("select 1 from upload_sessions where id = $1", [up])).rows.length, 0);
      assert.equal((await q.query("select 1 from upload_parts where upload_id = $1", [up])).rows.length, 0);
      await refuses(q, PUT, [up, 0, Buffer.from([9, 9, 9])], /upload not found/);
      assert.equal((await q.query("delete from upload_sessions where id = $1 returning 1", [up])).rows.length, 0);
    }
    await become(q, U.morgan);
    assert.equal((await q.query("delete from upload_sessions where id = $1 returning 1", [up])).rows.length, 1);
    assert.equal((await q.query("select 1 from upload_parts where upload_id = $1", [up])).rows.length, 0);
  });
});

test("one person can't fill the database with unfinished uploads", async () => {
  await as(U.morgan, async (q) => {
    for (let i = 0; i < 10; i++) await start(q, "a.pdf", 20971520);
    await refuses(q, "select start_upload('b.pdf', 1)", [], /too many uploads/);
  });
});

const tpl = (q: Queryable, fields: unknown[]) => q.query<{ id: string }>(
  "insert into form_templates (title, scope, fields, created_by, status) values ('Weekly plan', 'family', $1::jsonb, $2, 'published') returning id", [JSON.stringify(fields), U.admin]);
const HEAD = { key: "h", label: "This week", type: "heading" };
const NOTE = { key: "n", label: "x".repeat(1500), type: "note" };
const PICK = { key: "pace", label: "Pace", type: "choice", options: ["Gentle", "Busy"], required: true };
const ANY = { key: "likes", label: "Likes", type: "checks", options: ["Mud", "Music, loud"] };

test("choices need options, and a form needs something to answer", async () => {
  await as(U.admin, async (q) => {
    const sql = "insert into form_templates (title, scope, fields, created_by) values ('Weekly plan', 'family', $1::jsonb, $2)";
    for (const bad of [[HEAD, NOTE], [{ ...PICK, options: undefined }], [{ ...PICK, options: [] }], [{ ...PICK, options: ["a\nb"] }], [{ ...PICK, options: "Gentle" }], [{ ...HEAD, label: "x".repeat(201) }, PICK]]) {
      await refuses(q, sql, [JSON.stringify(bad), U.admin], /check constraint/);
    }
    await q.query(sql, [JSON.stringify([HEAD, NOTE, PICK, ANY]), U.admin]);
  });
});

test("only choices on the form are kept, and headings hold no answers", async () => {
  await as(U.admin, async (q) => {
    const t = (await tpl(q, [HEAD, NOTE, PICK, ANY])).rows[0].id;
    const send = async () => { await become(q, U.admin); const r = (await q.query<{ id: string }>("select send_form($1, $2, null, null) id", [t, FERN])).rows[0].id; await become(q, U.morgan); return r; };
    const answers = async (r: string) => (await q.query<{ a: Record<string, string> }>("select answers a from form_responses where request_id = $1", [r])).rows[0].a;
    let r = await send();
    await refuses(q, "select submit_form($1, $2, null)", [r, { pace: "Frantic" }], /please answer: Pace/);
    await q.query("select submit_form($1, $2, null)", [r, { pace: "Busy", likes: "Mud\nMusic, loud", h: "sneaky" }]);
    assert.deepEqual(await answers(r), { pace: "Busy", likes: "Mud\nMusic, loud" });
    r = await send();
    await q.query("select submit_form($1, $2, null)", [r, { pace: "Gentle", likes: "Mud\nLava" }]);
    assert.deepEqual(await answers(r), { pace: "Gentle" });
  });
});

test("form files: Word is accepted, a program isn't", async () => {
  await as(U.admin, async (q) => {
    const t = (await tpl(q, [{ key: "f", label: "Upload it", type: "file" }])).rows[0].id;
    const r = (await q.query<{ id: string }>("select send_form($1, $2, null, null) id", [t, FERN])).rows[0].id;
    await become(q, U.morgan);
    const sql = "select attach_form_file($1, $2, $3, 'x', $4)", f = randomUUID();
    await q.query(sql, [r, f, `${FERN}/family/${f}.docx`, "application/vnd.openxmlformats-officedocument.wordprocessingml.document"]);
    await refuses(q, sql, [r, randomUUID(), `${FERN}/family/${randomUUID()}.pdf`, "application/x-msdownload"], /not allowed/);
  });
});
