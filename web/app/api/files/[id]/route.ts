import { NextResponse, type NextRequest } from "next/server";
import { cookies } from "next/headers";
import { readSession } from "@/lib/auth/service";
import { SESSION_COOKIE } from "@/lib/auth/session";
import { asUser } from "@/lib/db/server";
import { fileResponseHeaders, fileStream, readFileBytes } from "@/lib/storage";

const UUID = /^[0-9a-f-]{36}$/i;

/*
  Authorised download. Every request asks the database (as the signed-in
  person, under row-level security) whether they may see this document, then
  streams the bytes itself. No signed link is handed out, so withdrawing
  access or consent takes effect on the very next request, and nothing is
  cached by the browser or any proxy.
*/
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  const s = token ? await readSession(token) : null;
  if (!s) return NextResponse.json({ error: "sign in required" }, { status: 401 });
  if (!UUID.test(id)) return NextResponse.json({ error: "not found" }, { status: 404 });
  const doc = await asUser({ id: s.userId, aal: s.aal }, async (q) => {
    const d = (await q.query<{ storage_path: string; filename: string }>("select storage_path, filename from documents where id = $1", [id])).rows[0];
    // Downloads of family documents (not photos) are recorded in the audit history.
    if (d) await q.query("select log_document_access($1)", [id]);
    return d;
  });
  // Not found and not allowed look the same, so ids can't be probed.
  if (!doc) return NextResponse.json({ error: "not found" }, { status: 404, headers: { "Cache-Control": "no-store" } });
  try {
    const bytes = await readFileBytes(doc.storage_path);
    return new NextResponse(fileStream(bytes), { headers: fileResponseHeaders(doc.storage_path, doc.filename) });
  } catch {
    return NextResponse.json({ error: "not found" }, { status: 404, headers: { "Cache-Control": "no-store" } });
  }
}
