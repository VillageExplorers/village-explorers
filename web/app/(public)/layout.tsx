import { SiteHeader } from "@/components/site/SiteHeader";
import { SiteFooter } from "@/components/site/SiteFooter";
import { PageMotion } from "@/components/site/PageMotion";
import { AnnouncementBar, PreviewBar } from "@/components/site/SiteNotices";

// Publishing refreshes every page at once. This timer only covers what no one
// publishes: an announcement reaching its last day.
export const revalidate = 300;

/** Public website shell. No authentication, no family data. */
export default function PublicLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <a href="#main" className="ve-skip">
        Skip to content
      </a>
      <PageMotion />
      <AnnouncementBar />
      <SiteHeader />
      <main id="main" tabIndex={-1}>
        {children}
      </main>
      <SiteFooter />
      <PreviewBar />
    </>
  );
}
