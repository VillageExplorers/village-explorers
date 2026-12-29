import { NextResponse, type NextRequest } from "next/server";
import { cookies } from "next/headers";
import { readSession } from "@/lib/auth/service";
import { SESSION_COOKIE } from "@/lib/auth/session";
import type { SessionUser } from "@/lib/db/server";

/** Who is uploading: signed in, and asking from our own pages. */
export async function uploader(req: NextRequest): Promise<SessionUser | NextResponse> {
  const site = req.headers.get("sec-fetch-site");
  if (site && site !== "same-origin") return NextResponse.json({ error: "not allowed" }, { status: 403 });
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  const s = token ? await readSession(token) : null;
  // Staff finish two-step sign-in before they can do anything, this included.
  if (!s || (s.staffRole && s.aal !== "aal2")) {
    return NextResponse.json({ error: "You've been signed out. Sign in again in another tab, then choose Try again." }, { status: 401 });
  }
  return { id: s.userId, aal: s.aal };
}
