/*
  Server-side gate for every family or admin query.

  Each request runs inside a transaction that drops to the low-privilege
  "authenticated" role and sets the signed-in user's id as the JWT subject.
  Row-level security then decides which rows exist for that user. There is
  no code path that queries family data as the database owner.

  The userId must come from a verified session (never from a request body).
*/

export type Queryable = {
  query<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<{ rows: T[] }>;
};

export type TransactionalDb = {
  transaction<R>(fn: (tx: Queryable & { rollback(): Promise<void> }) => Promise<R>): Promise<R>;
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** aal2 means this session passed multi-factor authentication. Staff access requires it. */
export type Assurance = "aal1" | "aal2";

export async function withUser<R>(
  db: TransactionalDb,
  userId: string,
  fn: (q: Queryable) => Promise<R>,
  opts: { aal?: Assurance } = {},
): Promise<R> {
  if (!UUID.test(userId)) throw new Error("withUser needs a verified user id");
  const aal: Assurance = opts.aal === "aal2" ? "aal2" : "aal1";
  return db.transaction(async (tx) => {
    await tx.query("set local role authenticated");
    await tx.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify({ sub: userId, role: "authenticated", aal })]);
    return fn(tx);
  });
}

export class ForbiddenError extends Error {
  status = 403;
}

export type ChildPermission =
  | "access"
  | "view_plan"
  | "log_observations"
  | "view_photos"
  | "upload_photos"
  | "view_support_needs"
  | "view_documents"
  | "message_team";

/**
 * Server-level check before doing work for a child. It asks the same
 * child_perm() function the RLS policies use, so the two layers can't drift.
 */
export async function requireChildPermission(q: Queryable, childId: string, perm: ChildPermission): Promise<void> {
  const { rows } = await q.query<{ ok: boolean }>("select child_perm($1, $2) as ok", [childId, perm]);
  if (!rows[0]?.ok) throw new ForbiddenError(`Not allowed: ${perm}`);
}
