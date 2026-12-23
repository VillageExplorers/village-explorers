import { NextResponse, type NextRequest } from "next/server";
import { asSessionUser, currentSession } from "@/lib/auth/session";
import { asUser, isHosted, serviceDb } from "@/lib/db/server";
import { isProduction } from "@/lib/server/env";
import { readFileBytes } from "@/lib/storage";
import { UUID } from "@/lib/server/run";

const missing = () => new NextResponse("Not found", { status: 404, headers: { "Cache-Control": "no-store" } });

/** Founder photos. Public while a published section uses them; otherwise only owners and admins, for drafts and history. */
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID.test(id) || (isProduction && !isHosted())) return missing();
  try {
    let path = (await (await serviceDb()).query<{ p: string | null }>("select published_site_image($1) p", [id])).rows[0]?.p ?? null;
    const isPublic = Boolean(path);
    if (!path) {
      const s = await currentSession();
      if (!s) return missing();
      path = (await asUser(asSessionUser(s), async (q) =>
        (await q.query<{ p: string }>("select storage_path p from site_images where id = $1", [id])).rows[0]?.p)) ?? null;
    }
    if (!path) return missing();
    return new NextResponse(Buffer.from(await readFileBytes(path)), {
      headers: {
        "Content-Type": "image/jpeg",
        "Cache-Control": isPublic ? "public, max-age=300" : "private, no-store",
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy": "default-src 'none'; sandbox",
      },
    });
  } catch {
    return missing();
  }
}
