/*
  Directive 003 rules: blended families, scoped staff access, MFA for staff,
  verified-email invitations, revocation, restricted audit, membership vs.
  access, export and deletion, and the learning cycle. Fictional data only.
  Run: npm run test:db
*/
import { test, before } from "node:test";
import assert from "node:assert/strict";
import type { PGlite } from "@electric-sql/pglite";
import { createLocalDb } from "../../lib/db/local.ts";
import { withUser, type Queryable, type Assurance } from "../../lib/db/withUser.ts";

const id = (n: string) => `00000000-0000-4000-8000-${n.padStart(12, "0")}`;
const U = {
  admin: id("a1"),
  educator: id("a2"),
  morgan: id("b1"),
  riley: id("b2"),
  sam: id("b3"),
  ada: id("b4"),
  casey: id("b6"),
  jordan: id("b7"),
  dana: id("d1"),
};
const C = { juniper: id("c1"), wren: id("c2"), otis: id("c3"), bramble: id("c4") };
const FERN = id("f1");
const BROOK = id("f2");
const LEAF = id("101");
const LEAF_45 = id("201");
const JUNIPER_ITEM = id("401");

let db: PGlite;
before(async () => {
  db = await createLocalDb({ seed: true });
});

type Tx = Queryable & { rollback(): Promise<void> };
const STAFF = new Set([U.admin, U.educator]);

/** Run as a user, then roll back. */
async function as<R>(user: string, fn: (q: Queryable) => Promise<R>, aal?: Assurance): Promise<R> {
  let out!: R;
  await withUser(db, user, async (q) => {
    out = await fn(q);
    await (q as Tx).rollback();
  }, { aal: aal ?? (STAFF.has(user) ? "aal2" : "aal1") }).catch((e) => {
    if (!/rollback/i.test(String(e?.message))) throw e;
  });
  return out;
}
/** Run as a user and keep the changes. */
const commit = <R>(user: string, fn: (q: Queryable) => Promise<R>) =>
  withUser(db, user, fn, { aal: STAFF.has(user) ? "aal2" : "aal1" });

const names = async (q: Queryable, sql: string, params: unknown[] = []) =>
  (await q.query<{ v: string }>(sql, params)).rows.map((r) => r.v).sort();
const count = async (q: Queryable, sql: string, params: unknown[] = []) =>
  Number((await q.query<{ n: number }>(sql, params)).rows[0].n);
const fails = async (q: Queryable, sql: string, params: unknown[] = []) => {
  try {
    await q.query("savepoint t");
    await q.query(sql, params);
    await q.query("rollback to savepoint t");
    return false;
  } catch {
    await q.query("rollback to savepoint t");
    return true;
  }
};

test("blended family: each adult sees only the children they are a guardian of", async () => {
  await as(U.jordan, async (q) => {
    assert.deepEqual(await names(q, "select first_name v from children"), ["Bramble"]);
    assert.equal(await count(q, "select count(*) n from weekly_plans"), 0);
    assert.equal(await count(q, "select count(*) n from child_support_needs"), 0, "no support needs for Juniper");
    assert.equal(await count(q, "select count(*) n from families"), 1, "Jordan is on the family account");
  });
  for (const parent of [U.morgan, U.riley]) {
    await as(parent, async (q) => {
      assert.ok(!(await names(q, "select first_name v from children")).includes("Bramble"));
    });
  }
});

test("caregiver management is per child: Jordan manages Bramble's caregivers only", async () => {
  await as(U.jordan, async (q) => {
    assert.ok(!(await fails(q, "select create_invitation($1, 'sitter@test.invalid', 'caregiver', array[$2]::uuid[], $3)", [FERN, C.bramble, "j".repeat(40)])));
    assert.ok(await fails(q, "select create_invitation($1, 'sitter@test.invalid', 'caregiver', array[$2]::uuid[], $3)", [FERN, C.juniper, "k".repeat(40)]));
    assert.ok(await fails(q, "select revoke_caregiver($1, $2)", [C.juniper, U.sam]));
  });
});

test("staff need an MFA session: without it they see no family records", async () => {
  await as(U.admin, async (q) => {
    assert.equal(await count(q, "select count(*) n from children"), 0);
    assert.equal(await count(q, "select count(*) n from families"), 0);
    assert.equal(await count(q, "select count(*) n from audit_log"), 0);
    assert.ok(await fails(q, "select admin_create_family('X family', 'tier_29')"));
  }, "aal1");
});

test("staff see records only for families they are assigned to", async () => {
  await as(U.admin, async (q) => {
    assert.deepEqual(await names(q, "select name v from families"), ["Brookside family", "Fernhollow family"], "directory");
    assert.ok(!(await names(q, "select first_name v from children")).includes("Otis"), "no Brookside child records");
    assert.equal(await count(q, "select count(*) n from documents where family_id = $1", [BROOK]), 0);
    // Assigning is explicit, recorded with a reason, and opens the records.
    await q.query("select assign_staff($1, $2, 'Onboarding call with Dana')", [BROOK, U.admin]);
    assert.ok((await names(q, "select first_name v from children")).includes("Otis"));
    assert.equal(await count(q, "select count(*) n from audit_log where entity = 'staff_assignments' and family_id = $1", [BROOK]), 1);
  });
  await as(U.educator, async (q) => {
    assert.deepEqual(await names(q, "select name v from families"), ["Fernhollow family"], "educators have no directory");
    assert.ok(await fails(q, "select assign_staff($1, $2, 'self-assign')", [BROOK, U.educator]), "only admins assign");
    assert.equal(await count(q, "select count(*) n from audit_log"), 0, "audit history is admin-only");
  });
});

test("invitations need a verified email, expire, and work once", async () => {
  await db.query("insert into auth.users (id, email) values ($1, 'unverified@test.invalid')", [id("e9")]);
  await db.query("insert into profiles (id, display_name) values ($1, 'Unverified')", [id("e9")]);
  const tok = "v".repeat(48);
  const expired = "w".repeat(48);
  await commit(U.morgan, async (q) => {
    await q.query("select create_invitation($1, 'unverified@test.invalid', 'caregiver', array[$2]::uuid[], $3)", [FERN, C.wren, tok]);
    await q.query("select create_invitation($1, 'unverified@test.invalid', 'caregiver', array[$2]::uuid[], $3, null, null, '{}'::jsonb, interval '1 second')", [FERN, C.wren, expired]);
    assert.ok(await fails(q, "select create_invitation($1, 'x@test.invalid', 'caregiver', array[$2]::uuid[], $3, null, null, '{}'::jsonb, interval '60 days')", [FERN, C.wren, "z".repeat(48)]), "no long-lived links");
  });
  await as(id("e9"), async (q) => {
    assert.ok(await fails(q, "select accept_invitation($1)", [tok]), "unverified email is refused");
  });
  await db.query("update auth.users set email_confirmed_at = now() where id = $1", [id("e9")]);
  await db.query("update invitations set expires_at = now() - interval '1 minute' where token_hash = encode(sha256(convert_to($1, 'UTF8')), 'hex')", [expired]);
  await as(id("e9"), async (q) => {
    assert.ok(await fails(q, "select accept_invitation($1)", [expired]), "expired link is refused");
    await q.query("select accept_invitation($1)", [tok]);
    assert.deepEqual(await names(q, "select first_name v from children"), ["Wren"]);
  });
});

test("revoking a caregiver takes effect on their very next query", async () => {
  await withUser(db, U.morgan, async (q) => {
    await q.query("select revoke_caregiver($1, $2)", [C.juniper, U.sam]);
    await q.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify({ sub: U.sam, role: "authenticated" })]);
    assert.equal(await count(q, "select count(*) n from children"), 0);
    assert.equal(await count(q, "select count(*) n from weekly_plans"), 0);
    assert.equal(await count(q, "select count(*) n from observations where author_id <> $1", [U.sam]), 0);
    assert.equal(await count(q, "select count(*) n from documents"), 0);
    await (q as Tx).rollback();
  }).catch((e) => assert.match(String(e.message), /rollback/i));
});

test("a co-guardian can see support needs but cannot change caregiver permissions", async () => {
  await as(U.riley, async (q) => {
    assert.equal(await count(q, "select count(*) n from child_support_needs"), 1);
    assert.ok(await fails(q, "select revoke_caregiver($1, $2)", [C.juniper, U.sam]));
  });
});

test("membership status never removes access to existing records", async () => {
  await withUser(db, U.morgan, async (q) => {
    await q.query("reset role");
    await q.query("update family_memberships set status = 'canceled' where family_id = $1", [FERN]);
    await q.query("set local role authenticated");
    assert.deepEqual(await names(q, "select first_name v from children"), ["Juniper", "Wren"]);
    assert.equal(await count(q, "select count(*) n from weekly_plans"), 1);
    const data = (await q.query<{ d: { children: unknown[] } }>("select export_family_data($1) d", [FERN])).rows[0].d;
    assert.equal(data.children.length, 2);
    assert.ok(await fails(q, "insert into children (family_id, first_name) values ($1, 'New')", [FERN]), "but cannot add a child");
    await (q as Tx).rollback();
  }).catch((e) => assert.match(String(e.message), /rollback/i));
});

test("export returns only what the requester may see", async () => {
  await as(U.riley, async (q) => {
    const d = (await q.query<{ d: { children: { child: { first_name: string } }[]; documents: Record<string, unknown>[] } }>(
      "select export_family_data($1) d", [FERN])).rows[0].d;
    assert.deepEqual(d.children.map((c) => c.child.first_name).sort(), ["Juniper", "Wren"]);
    assert.ok(d.documents.every((doc) => !("storage_path" in doc)), "no storage paths in exports");
  });
  await as(U.dana, async (q) => {
    const d = (await q.query<{ d: { family: unknown; children: unknown[] } }>("select export_family_data($1) d", [FERN])).rows[0].d;
    assert.equal(d.family, null);
    assert.equal(d.children.length, 0);
  });
});

test("deletion: account holder requests, grace period holds, assigned admin purges", async () => {
  await commit(U.dana, (q) => q.query("select request_family_deletion($1)", [BROOK]));
  await as(U.morgan, async (q) => {
    assert.ok(await fails(q, "select request_family_deletion($1)", [BROOK]));
  });
  await commit(U.admin, (q) => q.query("select assign_staff($1, $2, 'Process deletion request')", [BROOK, U.admin]));
  await as(U.admin, async (q) => {
    assert.ok(await fails(q, "select purge_family($1)", [BROOK]), "grace period not over");
  });
  await db.query("update deletion_requests set purge_after = now() - interval '1 day' where family_id = $1", [BROOK]);
  await as(U.educator, async (q) => {
    assert.ok(await fails(q, "select purge_family($1)", [BROOK]), "educators cannot purge");
  });
  const out = await commit(U.admin, async (q) =>
    (await q.query<{ r: { orphan_user_ids: string[] } }>("select purge_family($1) r", [BROOK])).rows[0].r);
  assert.deepEqual(out.orphan_user_ids, [U.dana]);
  assert.equal(Number((await db.query<{ n: number }>("select count(*) n from children where family_id = $1", [BROOK])).rows[0].n), 0);
  assert.equal(Number((await db.query<{ n: number }>("select count(*) n from consent_records where family_id = $1", [BROOK])).rows[0].n), 0);
  const leaks = await db.query<{ n: number }>(
    "select count(*) n from audit_log where family_id = $1 and details::text like '%Otis%'", [BROOK]);
  assert.equal(Number(leaks.rows[0].n), 0, "audit details redacted");
  assert.equal(Number((await db.query<{ n: number }>("select count(*) n from deletion_requests where family_id = $1 and completed_at is not null", [BROOK])).rows[0].n), 1);
  // The narrow purge exception does not open the log for anyone else.
  await assert.rejects(db.query("update audit_log set details = '{\"redacted\": true}' where family_id = $1", [FERN]), /append-only/);
});

test("learning cycle: complete, observe, review, adapt the next activity for one child", async () => {
  // Sam completes Juniper's activity and leaves an observation.
  const obsId = await commit(U.sam, async (q) => {
    const o = (await q.query<{ id: string }>(
      "insert into observations (child_id, author_id, plan_item_id, body, interests, discoveries) values ($1, $2, $3, 'Walked the floor map twice', '{maps,counting}', 'Counted 14 lines on the oak leaf') returning id",
      [C.juniper, U.sam, JUNIPER_ITEM])).rows[0].id;
    await q.query("insert into activity_completions (plan_item_id, child_id, completed_by, participation, observation_id) values ($1, $2, $3, 'dove_in', $4)",
      [JUNIPER_ITEM, C.juniper, U.sam, o]);
    await q.query("insert into plan_item_progress (plan_item_id, child_id, materials_checked, updated_by) values ($1, $2, '{leaves}', $3)",
      [JUNIPER_ITEM, C.juniper, U.sam]);
    assert.ok(await fails(q, "insert into activity_completions (plan_item_id, child_id, completed_by, participation) values ($1, $2, $3, 'dove_in')",
      [id("402"), C.wren, U.sam]), "not for the sibling");
    return o;
  });
  // Ada (photos only) cannot complete activities or read observations.
  await as(U.ada, async (q) => {
    assert.equal(await count(q, "select count(*) n from observations"), 0);
    assert.ok(await fails(q, "insert into activity_completions (plan_item_id, child_id, completed_by, participation) values ($1, $2, $3, 'watched')",
      [JUNIPER_ITEM, C.juniper, U.ada]));
  });
  // Staff review the feedback and write a personal adaptation for next week.
  const nextPlan = await commit(U.educator, async (q) => {
    await q.query("select review_feedback('observation', $1, 'Lean into maps next week')", [obsId]);
    const a = (await q.query<{ id: string }>(
      "select personalize_adaptation($1, $2, 'Juniper: walk-on map', '{\"steps\": [\"Tape a path on the floor\", \"Walk it\", \"Rub a leaf at each stop\"]}'::jsonb, $3, $4) id",
      [LEAF, C.juniper, LEAF_45, obsId])).rows[0].id;
    const p = (await q.query<{ id: string }>("insert into weekly_plans (child_id, week_start) values ($1, '2026-12-07') returning id", [C.juniper])).rows[0].id;
    await q.query("insert into plan_items (plan_id, master_id, adaptation_id, position, scheduled_on, informed_by) values ($1, $2, $3, 1, '2026-12-08', $4)",
      [p, LEAF, a, obsId]);
    return p;
  });
  // Not visible to Sam until published, then visible; never visible to Ada or Dana's family.
  await as(U.sam, async (q) => {
    assert.equal(await count(q, "select count(*) n from weekly_plans where id = $1", [nextPlan]), 0);
  });
  await commit(U.educator, (q) => q.query("select publish_plan($1)", [nextPlan]));
  await as(U.sam, async (q) => {
    assert.equal(await count(q, "select count(*) n from weekly_plans where id = $1", [nextPlan]), 1);
    assert.deepEqual(await names(q, "select label v from resource_adaptations where child_id is not null"), ["Juniper: walk-on map"]);
    const note = (await q.query<{ s: string }>("select staff_note s from observations where id = $1", [obsId])).rows[0].s;
    assert.equal(note, "Lean into maps next week");
  });
  await as(U.riley, async (q) => {
    assert.equal(await count(q, "select count(*) n from activity_completions"), 1, "guardians see the tracker");
  });
  await as(U.ada, async (q) => {
    assert.equal(await count(q, "select count(*) n from resource_adaptations where child_id is not null"), 0);
  });
});
