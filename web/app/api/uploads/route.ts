import { NextResponse, type NextRequest } from "next/server";
import { asUser } from "@/lib/db/server";
import { friendly } from "@/lib/lesson";
import { uploader } from "@/lib/server/uploader";
import { DOCUMENT_TYPES, MAX_FILE_MB, refuseFile } from "@/lib/uploadRules";

/** Begin an upload: the browser says what is coming and gets an id to send the parts to. */
export async function POST(req: NextRequest) {
  const who = await uploader(req);
  if (who instanceof NextResponse) return who;
  const b = (await req.json().catch(() => null)) as { filename?: unknown; size?: unknown } | null;
  const filename = String(b?.filename ?? "").trim().slice(-200);
  const size = Number(b?.size);
  if (!filename || !Number.isInteger(size)) return NextResponse.json({ error: "Choose a file." }, { status: 400 });
  const no = refuseFile(filename, size, DOCUMENT_TYPES, MAX_FILE_MB);
  if (no) return NextResponse.json({ error: no }, { status: 400 });
  try {
    const id = await asUser(who, async (q) => (await q.query<{ id: string }>("select start_upload($1, $2) id", [filename, size])).rows[0].id);
    return NextResponse.json({ id });
  } catch (e) {
    return NextResponse.json({ error: friendly(e) }, { status: /too many/i.test(String(e)) ? 400 : 503 });
  }
}
