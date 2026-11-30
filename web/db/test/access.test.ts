/*
  Authorization tests against the real schema and RLS policies, using only
  fictional records. Run: npm run test:db
*/
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { openTestDb, type TestDb } from "./harness.ts";
import { withUser, requireChildPermission, ForbiddenError, type Queryable } from "../../lib/db/withUser.ts";

const U = {
  admin: "00000000-0000-4000-8000-0000000000a1",
  educator: "00000000-0000-4000-8000-0000000000a2",
  morgan: "00000000-0000-4000-8000-0000000000b1", // account holder
  riley: "00000000-0000-4000-8000-0000000000b2", // co-guardian, other household
  sam: "00000000-0000-4000-8000-0000000000b3", // nanny, Juniper only
  ada: "00000000-0000-4000-8000-0000000000b4", // grandparent, photos only
  pat: "00000000-0000-4000-8000-0000000000b5", // revoked sitter
  casey: "00000000-0000-4000-8000-0000000000b6", // not yet invited
  dana: "00000000-0000-4000-8000-0000000000d1", // other family
};
const C = {
  juniper: "00000000-0000-4000-8000-0000000000c1",
  wren: "00000000-0000-4000-8000-0000000000c2",
  otis: "00000000-0000-4000-8000-0000000000c3",
};
const FERN = "00000000-0000-4000-8000-0000000000f1";

let db: TestDb;
before(async () => {
  db = await openTestDb();
});
after(() => db.close());

// Staff sessions in these tests have passed MFA (aal2); see platform.test.ts for aal1.
const STAFF = new Set([U.admin, U.educator]);

// Run as a user and roll back, so tests never leak writes into each other.
async function as<R>(user: string, fn: (q: Queryable) => Promise<R>): Promise<R> {
  let out!: R;
  await withUser(db, user, async (q) => {
    out = await fn(q);
    await (q as Queryable & { rollback(): Promise<void> }).rollback();
  }, { aal: STAFF.has(user) ? "aal2" : "aal1" }).catch((e) => {
    if (!/rollback/i.test(String(e?.message))) throw e;
  });
  return out;
}
const names = async (q: Queryable, sql: string, params: unknown[] = []) =>
  (await q.query<{ v: string }>(sql, params)).rows.map((r) => r.v).sort();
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
const count = async (q: Queryable, sql: string, params: unknown[] = []) =>
  Number((await q.query<{ n: number }>(sql, params)).rows[0].n);

test("account holder sees both children and support needs", async () => {
  await as(U.morgan, async (q) => {
    assert.deepEqual(await names(q, "select first_name v from children"), ["Juniper", "Wren"]);
    assert.equal(await count(q, "select count(*) n from child_support_needs"), 1);
  });
});

test("co-guardian in another household sees the children but cannot manage caregivers or billing", async () => {
  await as(U.riley, async (q) => {
    assert.deepEqual(await names(q, "select first_name v from children"), ["Juniper", "Wren"]);
    assert.equal(await count(q, "select count(*) n from family_memberships"), 1);
    assert.equal(
      await count(q, "with u as (update child_caregivers set can_view_support_needs = true where user_id = $1 returning 1) select count(*) n from u", [U.sam]),
      0,
    );
    assert.equal(await count(q, "with u as (update family_memberships set plan_code = 'tier_99' returning 1) select count(*) n from u"), 0);
  });
});

test("nanny sees only the child she cares for, and not the support-needs detail", async () => {
  await as(U.sam, async (q) => {
    assert.deepEqual(await names(q, "select first_name v from children"), ["Juniper"]);
    assert.equal(await count(q, "select count(*) n from child_support_needs"), 0);
    const guidance = (await q.query<{ g: string }>("select caregiver_guidance($1) g", [C.juniper])).rows[0].g;
    assert.match(guidance, /quiet minutes/);
    assert.equal(await count(q, "select count(*) n from weekly_plans"), 1);
  });
});

test("nanny can log an observation for her child but not for the sibling", async () => {
  await as(U.sam, async (q) => {
    assert.ok(!(await fails(q, "insert into observations (child_id, author_id, body) values ($1, $2, 'Counted 14 lines')", [C.juniper, U.sam])));
    assert.ok(await fails(q, "insert into observations (child_id, author_id, body) values ($1, $2, 'x')", [C.wren, U.sam]));
    assert.ok(await fails(q, "insert into observations (child_id, author_id, body) values ($1, $2, 'x')", [C.juniper, U.morgan]), "cannot post as someone else");
  });
});

test("caregiver cannot raise their own permissions", async () => {
  await as(U.sam, async (q) => {
    const changed = await count(q, "with u as (update child_caregivers set can_view_support_needs = true where user_id = $1 returning 1) select count(*) n from u", [U.sam]);
    assert.equal(changed, 0);
    assert.ok(await fails(q, "insert into child_caregivers (child_id, user_id, relationship) values ($1, $2, 'nanny')", [C.wren, U.sam]));
  });
});

test("photos-only grandparent: photos follow consent, plans stay hidden", async () => {
  await as(U.ada, async (q) => {
    assert.deepEqual(await names(q, "select first_name v from children"), ["Juniper", "Wren"]);
    assert.equal(await count(q, "select count(*) n from weekly_plans"), 0);
    assert.equal(await count(q, "select count(*) n from learning_profiles"), 0);
    // Sharing consent exists for Juniper only.
    assert.deepEqual(await names(q, "select filename v from documents"), ["leaf-map.jpg"]);
  });
});

test("withdrawing photo consent hides photos immediately, even from guardians", async () => {
  await withUser(db, U.morgan, async (q) => {
    await q.query("insert into consent_records (family_id, type, granted, policy_version, recorded_by) values ($1, 'photo_storage', false, 'draft-0.1', $2)", [FERN, U.morgan]);
    assert.equal(await count(q, "select count(*) n from documents where kind = 'photo'"), 0);
    assert.equal(await count(q, "select count(*) n from documents where kind = 'consent_form'"), 1);
    assert.equal(await count(q, "with u as (update consent_records set granted = true returning 1) select count(*) n from u"), 0, "consent history cannot be edited");
    await (q as Queryable & { rollback(): Promise<void> }).rollback();
  }).catch((e) => assert.match(String(e.message), /rollback/i));
});

test("a photo shared with 'Bianca only' stays hidden from caregivers", async () => {
  await as(U.sam, async (q) => {
    assert.deepEqual(await names(q, "select filename v from documents"), ["leaf-map.jpg"]);
  });
  await as(U.morgan, async (q) => {
    assert.deepEqual(await names(q, "select filename v from documents where kind = 'photo'"), ["bath-time.jpg", "leaf-map.jpg", "water-tray.jpg"]);
  });
});

test("revoked sitter sees nothing", async () => {
  await as(U.pat, async (q) => {
    assert.equal(await count(q, "select count(*) n from children"), 0);
    assert.equal(await count(q, "select count(*) n from families"), 0);
    assert.equal(await count(q, "select count(*) n from documents"), 0);
  });
});

test("another family cannot see Fernhollow at all", async () => {
  await as(U.dana, async (q) => {
    assert.deepEqual(await names(q, "select first_name v from children"), ["Otis"]);
    for (const t of ["observations", "documents", "message_threads", "consent_records", "child_support_needs", "households"]) {
      assert.equal(await count(q, `select count(*) n from ${t}`), 0, t);
    }
    assert.deepEqual(await names(q, "select display_name v from profiles where display_name like '%Fernhollow%'"), []);
  });
});

test("draft plans and draft library content stay staff-only", async () => {
  await as(U.morgan, async (q) => {
    assert.equal(await count(q, "select count(*) n from weekly_plans"), 1, "Wren's draft is hidden");
    assert.deepEqual(await names(q, "select title v from master_resources where collection is null"), ["Leaf Rubbing Treasure Map"]);
    assert.equal(await count(q, "select count(*) n from master_resources where status <> 'published'"), 0, "no drafts of any kind");
    assert.ok(await fails(q, "select duplicate_master($1)", ["00000000-0000-4000-8000-000000000101"]));
  });
  await as(U.educator, async (q) => {
    assert.equal(await count(q, "select count(*) n from weekly_plans"), 2);
    const copy = (await q.query<{ id: string }>("select duplicate_master($1) id", ["00000000-0000-4000-8000-000000000101"])).rows[0].id;
    assert.equal(await count(q, "select count(*) n from resource_adaptations where master_id = $1 and status = 'draft'", [copy]), 2);
  });
});

test("invitation: hashed token, email must match, scoped to the invited child", async () => {
  const token = "test-token-" + "x".repeat(40);
  await withUser(db, U.morgan, async (q) => {
    await q.query(
      "select create_invitation($1, 'casey.newcaregiver@test.invalid', 'caregiver', array[$2]::uuid[], $3, 'sitter', null, $4::jsonb)",
      [FERN, C.wren, token, JSON.stringify({ can_log_observations: true })],
    );
    const stored = (await q.query<{ h: string }>("select token_hash h from invitations")).rows[0].h;
    assert.notEqual(stored, token);
    assert.equal(stored.length, 64);
  });
  await as(U.sam, async (q) => {
    assert.ok(await fails(q, "select accept_invitation($1)", [token]), "wrong person cannot use the link");
  });
  await withUser(db, U.casey, async (q) => {
    await q.query("select accept_invitation($1)", [token]);
    assert.deepEqual(await names(q, "select first_name v from children"), ["Wren"]);
    assert.equal(await count(q, "select count(*) n from child_support_needs"), 0);
  });
  await as(U.casey, async (q) => {
    assert.ok(await fails(q, "select accept_invitation($1)", [token]), "a link works once");
  });
});

test("non-guardian cannot invite", async () => {
  await as(U.riley, async (q) => {
    assert.ok(await fails(q, "select create_invitation($1, 'x@test.invalid', 'caregiver', array[$2]::uuid[], $3)", [FERN, C.wren, "y".repeat(40)]));
  });
});

test("membership entitlements cap children", async () => {
  await withUser(db, U.dana, async (q) => {
    // tier_9 allows one child; Otis is already enrolled.
    assert.ok(await fails(q, "insert into children (family_id, first_name) values ('00000000-0000-4000-8000-0000000000f2', 'Second')"));
  });
});

test("audit log records changes and cannot be edited, even by an admin", async () => {
  await as(U.admin, async (q) => {
    assert.ok((await count(q, "select count(*) n from audit_log where entity = 'child_caregivers'")) >= 1);
    assert.equal(await count(q, "with d as (delete from audit_log returning 1) select count(*) n from d"), 0);
  });
  // Even the database owner, which bypasses row-level security, is stopped by the trigger.
  await assert.rejects(db.query("delete from audit_log"), /append-only/);
  await assert.rejects(db.query("update consent_records set granted = false"), /append-only/);
  await as(U.morgan, async (q) => {
    assert.equal(await count(q, "select count(*) n from audit_log"), 0, "families cannot read the audit log");
  });
});

test("server-level check uses the same rules as the database", async () => {
  await as(U.sam, async (q) => {
    await requireChildPermission(q, C.juniper, "log_observations");
    await assert.rejects(requireChildPermission(q, C.wren, "view_plan"), ForbiddenError);
    await assert.rejects(requireChildPermission(q, C.juniper, "view_support_needs"), ForbiddenError);
  });
  await assert.rejects(withUser(db, "not-a-uuid", async () => 1));
});
