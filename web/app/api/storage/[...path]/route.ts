import { NextResponse, type NextRequest } from "next/server";
import { CONTENT_TYPES, readStoredFile, verifySignedUrl } from "@/lib/storage";
import { isHosted } from "@/lib/db/server";

/** Serves a stored file only for a valid, unexpired signature. */
export async function GET(req: NextRequest, { params }: { params: Promise<{ path: string[] }> }) {
  if (isHosted()) return NextResponse.json({ error: "not found" }, { status: 404 });
  const path = (await params).path.join("/");
  const check = verifySignedUrl(path, req.nextUrl.searchParams.get("exp"), req.nextUrl.searchParams.get("sig"));
  if (check !== "ok") {
    return NextResponse.json({ error: check === "expired" ? "link expired" : "invalid link" }, { status: 403 });
  }
  try {
    const bytes = await readStoredFile(path);
    const ext = path.split(".").pop() ?? "";
    return new NextResponse(new Uint8Array(bytes), {
      headers: {
        "Content-Type": CONTENT_TYPES[ext] ?? "application/octet-stream",
        "Content-Disposition": /^(jpg|png|webp)$/.test(ext) ? "inline" : "attachment",
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy": "default-src 'none'; img-src 'self'; sandbox",
      },
    });
  } catch {
    return NextResponse.json({ error: "not found" }, { status: 404 });
  }
}
