import { NextResponse, type NextRequest } from "next/server";
import { cookies } from "next/headers";
import { readSession } from "@/lib/auth/service";
import { SESSION_COOKIE } from "@/lib/auth/session";
import { asUser } from "@/lib/db/server";
import { signedUrl } from "@/lib/storage";

const UUID = /^[0-9a-f-]{36}$/i;

/** Coloring sheets and printables: the database decides (via the resource's own rules), then a 60-second signed link. */
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  const s = token ? await readSession(token) : null;
  if (!s) return NextResponse.json({ error: "sign in required" }, { status: 401 });
  if (!UUID.test(id)) return NextResponse.json({ error: "not found" }, { status: 404 });
  const f = await asUser({ id: s.userId, aal: s.aal }, async (q) =>
    (await q.query<{ storage_path: string }>("select storage_path from library_files where id = $1", [id])).rows[0]);
  if (!f) return NextResponse.json({ error: "not found" }, { status: 404 });
  const res = NextResponse.redirect(new URL(await signedUrl(f.storage_path), req.url), 302);
  res.headers.set("Cache-Control", "private, no-store");
  res.headers.set("Referrer-Policy", "no-referrer");
  return res;
}
