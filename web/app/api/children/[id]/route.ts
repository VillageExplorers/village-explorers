import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { readSession } from "@/lib/auth/service";
import { SESSION_COOKIE } from "@/lib/auth/session";
import { asUser } from "@/lib/db/server";

const UUID = /^[0-9a-f-]{36}$/i;

/** A child's summary and published plans, as JSON. Row-level security decides what exists. */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  const s = token ? await readSession(token) : null;
  if (!s) return NextResponse.json({ error: "sign in required" }, { status: 401 });
  if (!UUID.test(id)) return NextResponse.json({ error: "not found" }, { status: 404 });
  const data = await asUser({ id: s.userId, aal: s.aal }, async (q) => {
    const child = (await q.query("select id, first_name, birth_month from children where id = $1", [id])).rows[0];
    if (!child) return null;
    const profile = (await q.query("select interests, goals, preferences from learning_profiles where child_id = $1", [id])).rows[0] ?? null;
    const plans = (await q.query("select id, week_start, status from weekly_plans where child_id = $1 order by week_start", [id])).rows;
    return { child, profile, plans };
  });
  if (!data) return NextResponse.json({ error: "not found" }, { status: 404 });
  return NextResponse.json(data, { headers: { "Cache-Control": "private, no-store" } });
}
