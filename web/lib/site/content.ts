/*
  The public website's content for this request.

  Visitors get published content over the built-in wording. An owner or admin
  who turned on preview gets drafts instead: Next's preview cookie only asks
  for them, and the signed-in session is checked again here every time.
*/
import { draftMode } from "next/headers";
import { cache } from "react";
import { asSessionUser, currentSession } from "@/lib/auth/session";
import { asUser, isHosted, serviceDb } from "@/lib/db/server";
import { isProduction } from "@/lib/server/env";
import { resolveContent, type SiteContent } from "./sections";

type Row = { key: string; content: unknown };

export const isPreviewing = cache(async (): Promise<boolean> => {
  if (!(await draftMode()).isEnabled) return false;
  const s = await currentSession();
  return Boolean(s && s.aal === "aal2" && (s.staffRole === "owner" || s.staffRole === "admin"));
});

export const siteContent = cache(async (): Promise<SiteContent> => {
  if (await isPreviewing()) {
    const s = (await currentSession())!;
    return resolveContent(await asUser(asSessionUser(s), async (q) =>
      (await q.query<Row>("select key, coalesce(draft, published) content from site_sections where coalesce(draft, published) is not null")).rows));
  }
  // A deployment with no database yet is still a complete website.
  if (isProduction && !isHosted()) return resolveContent([]);
  try {
    return resolveContent((await (await serviceDb()).query<Row>("select key, content from published_site_content()")).rows);
  } catch (e) {
    // Before the migration has run, and while building, use the built-in wording.
    // Otherwise fail the refresh, so visitors keep the last good page instead of old wording.
    const missing = /published_site_content/.test(String((e as Error)?.message));
    if (missing || process.env.NEXT_PHASE === "phase-production-build") {
      console.warn("Website content isn't available; using the built-in wording.");
      return resolveContent([]);
    }
    throw e;
  }
});
