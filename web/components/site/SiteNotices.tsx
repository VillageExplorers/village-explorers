import Link from "next/link";
import { stopPreviewAction } from "@/app/admin/website/actions";
import { isPreviewing, siteContent } from "@/lib/site/content";
import { ANNOUNCEMENT_LINKS, announcementOn, ohioToday } from "@/lib/site/sections";
import styles from "./notices.module.css";

/** The founders' announcement, above the header on every public page. */
export async function AnnouncementBar() {
  const { announcement: a } = await siteContent();
  if (!announcementOn(a, ohioToday())) return null;
  return (
    <aside className={styles.announcement} aria-label="Announcement" data-testid="announcement">
      <p>
        {a.text}
        {a.link ? <> <Link href={a.link}>{ANNOUNCEMENT_LINKS[a.link]}</Link></> : null}
      </p>
    </aside>
  );
}

/** Only owners and admins previewing drafts ever see this. */
export async function PreviewBar() {
  if (!(await isPreviewing())) return null;
  return (
    <aside className={styles.preview} aria-label="Preview" data-testid="preview-bar">
      <p><strong>Preview.</strong> You&apos;re seeing drafts. Visitors don&apos;t see them until you publish.</p>
      <div>
        <Link href="/admin/website" prefetch={false}>Back to editing</Link>
        <form action={stopPreviewAction}><button type="submit">Stop preview</button></form>
      </div>
    </aside>
  );
}
