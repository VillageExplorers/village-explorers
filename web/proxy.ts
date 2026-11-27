/*
  First gate for signed-in areas: without a session cookie, send people to
  sign in. This is a convenience, not the control. Every page, action and API
  route verifies the session itself, and the database checks permissions on
  every query.
*/
import { NextResponse, type NextRequest } from "next/server";

export function proxy(req: NextRequest) {
  if (req.cookies.has("ve_session")) return NextResponse.next();
  const url = req.nextUrl.clone();
  url.pathname = "/sign-in";
  url.search = `?next=${encodeURIComponent(req.nextUrl.pathname)}`;
  return NextResponse.redirect(url);
}

export const config = { matcher: ["/portal/:path*", "/admin/:path*"] };
