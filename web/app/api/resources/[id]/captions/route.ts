import { NextResponse, type NextRequest } from "next/server";
import { cookies } from "next/headers";
import { readSession } from "@/lib/auth/service";
import { SESSION_COOKIE } from "@/lib/auth/session";
import { asUser } from "@/lib/db/server";

/** Captions (WebVTT) for a training video, served only to people who can open the resource. */
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  const s = token ? await readSession(token) : null;
  if (!s || !/^[0-9a-f-]{36}$/i.test(id)) return new NextResponse("not found", { status: 404 });
  const vtt = await asUser({ id: s.userId, aal: s.aal }, async (q) =>
    (await q.query<{ c: string | null }>("select body ->> 'captions' c from master_resources where id = $1", [id])).rows[0]?.c ?? null);
  if (!vtt || !vtt.startsWith("WEBVTT")) return new NextResponse("not found", { status: 404 });
  return new NextResponse(vtt, { headers: { "Content-Type": "text/vtt; charset=utf-8", "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" } });
}
