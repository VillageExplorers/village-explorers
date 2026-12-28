import { NextResponse, type NextRequest } from "next/server";
import { asUser } from "@/lib/db/server";
import { uploader } from "@/lib/server/uploader";
import { PART_BYTES } from "@/lib/uploadRules";

type Ctx = { params: Promise<{ id: string }> };
const UUID = /^[0-9a-f-]{36}$/i;
const gone = () => NextResponse.json({ error: "That upload has expired. Please choose the file again." }, { status: 404 });

/** One numbered part of a file. Sending a part twice is harmless. */
export async function PUT(req: NextRequest, { params }: Ctx) {
  const who = await uploader(req);
  if (who instanceof NextResponse) return who;
  const { id } = await params;
  const n = Number(req.nextUrl.searchParams.get("part"));
  if (!UUID.test(id) || !Number.isInteger(n)) return gone();
  if (Number(req.headers.get("content-length") ?? 0) > PART_BYTES) return NextResponse.json({ error: "That part is too large." }, { status: 413 });
  const bytes = Buffer.from(await req.arrayBuffer());
  try {
    await asUser(who, (q) => q.query("select put_upload_part($1, $2, $3)", [id, n, bytes]));
    return new NextResponse(null, { status: 204 });
  } catch (e) {
    if (/upload not found/.test(String(e))) return gone();
    // A part cut short on the way is worth sending again; anything else is worth logging too.
    if (!/does not fit/.test(String(e))) console.error("upload part failed", e);
    return NextResponse.json({ error: "That part didn't arrive whole." }, { status: 503 });
  }
}

/** The person took the file off the form before saving. */
export async function DELETE(req: NextRequest, { params }: Ctx) {
  const who = await uploader(req);
  if (who instanceof NextResponse) return who;
  const { id } = await params;
  if (UUID.test(id)) await asUser(who, (q) => q.query("delete from upload_sessions where id = $1", [id]));
  return new NextResponse(null, { status: 204 });
}
