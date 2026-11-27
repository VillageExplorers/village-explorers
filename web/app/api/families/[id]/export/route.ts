import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { readSession } from "@/lib/auth/service";
import { SESSION_COOKIE } from "@/lib/auth/session";
import { asUser } from "@/lib/db/server";

const UUID = /^[0-9a-f-]{36}$/i;

/**
 * Family data export as JSON. Runs export_family_data() with the requester's
 * own permissions, so each person gets exactly what they can already see.
 */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  const s = token ? await readSession(token) : null;
  if (!s) return NextResponse.json({ error: "sign in required" }, { status: 401 });
  if (!UUID.test(id)) return NextResponse.json({ error: "not found" }, { status: 404 });
  const data = await asUser({ id: s.userId, aal: s.aal }, async (q) => {
    const allowed = (await q.query<{ ok: boolean }>("select is_guardian($1) or staff_family($1) as ok", [id])).rows[0]?.ok;
    if (!allowed) return null;
    return (await q.query<{ d: unknown }>("select export_family_data($1) d", [id])).rows[0].d;
  });
  if (!data) return NextResponse.json({ error: "not found" }, { status: 404 });
  return new NextResponse(JSON.stringify(data, null, 2), {
    headers: {
      "Content-Type": "application/json",
      "Content-Disposition": `attachment; filename="village-explorers-export-${new Date().toISOString().slice(0, 10)}.json"`,
      "Cache-Control": "private, no-store",
    },
  });
}
