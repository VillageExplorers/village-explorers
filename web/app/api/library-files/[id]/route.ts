import { NextResponse, type NextRequest } from "next/server";
import { cookies } from "next/headers";
import { readSession } from "@/lib/auth/service";
import { SESSION_COOKIE } from "@/lib/auth/session";
import { asUser } from "@/lib/db/server";
import { fileResponseHeaders, fileStream, readFileBytes } from "@/lib/storage";

const UUID = /^[0-9a-f-]{36}$/i;

/** Coloring sheets and printables: the resource's own rules decide, checked on every request, then the app streams the file. */
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  const s = token ? await readSession(token) : null;
  if (!s) return NextResponse.json({ error: "sign in required" }, { status: 401 });
  if (!UUID.test(id)) return NextResponse.json({ error: "not found" }, { status: 404 });
  const f = await asUser({ id: s.userId, aal: s.aal }, async (q) =>
    (await q.query<{ storage_path: string; filename: string }>("select storage_path, filename from library_files where id = $1", [id])).rows[0]);
  if (!f) return NextResponse.json({ error: "not found" }, { status: 404, headers: { "Cache-Control": "no-store" } });
  try {
    return new NextResponse(fileStream(await readFileBytes(f.storage_path)), { headers: fileResponseHeaders(f.storage_path, f.filename) });
  } catch {
    return NextResponse.json({ error: "not found" }, { status: 404, headers: { "Cache-Control": "no-store" } });
  }
}
