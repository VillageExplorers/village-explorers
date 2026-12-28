"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type MouseEvent } from "react";
import { join, publicNav } from "@/content/site";
import { headerHeight, scrollToSection } from "@/lib/sectionScroll";
import styles from "./site.module.css";

const SECTIONS = publicNav.map((i) => i.section);

/*
  On the homepage every tab scrolls to its section (smoothly, below the
  sticky header) and the underline follows the section in view. On other
  pages the tabs open their own page and the underline marks that route.
  Homepage links like /#faq from other pages land on the right spot too.
*/
export function SiteHeader() {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const onHome = pathname === "/";
  const [activeSection, setActiveSection] = useState<string | null>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  // While a tab-triggered scroll runs, the underline stays on the target instead of sweeping past every section.
  const lockRef = useRef<(() => void) | null>(null);

  // Close the mobile menu after navigating.
  useEffect(() => setOpen(false), [pathname]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        toggleRef.current?.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    panelRef.current?.querySelector<HTMLElement>("a")?.focus();
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [open]);

  // Which homepage section is in view: the last one whose top has reached the header.
  const spy = useCallback(() => {
    if (lockRef.current) return;
    const line = headerHeight() + window.innerHeight * 0.25;
    let current: string | null = null;
    // Every section counts, in page order, so a section without a tab turns the underline off.
    document.querySelectorAll<HTMLElement>("#main section.ve-section[id]").forEach((el) => {
      if (el.getBoundingClientRect().top <= line) current = (SECTIONS as readonly string[]).includes(el.id) ? el.id : null;
    });
    // At the very bottom, the last short sections can't reach the line.
    if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2) {
      const last = [...SECTIONS].reverse().find((id) => {
        const r = document.getElementById(id)?.getBoundingClientRect();
        return r && r.top < window.innerHeight && r.bottom > headerHeight();
      });
      if (last) current = last;
    }
    setActiveSection(current);
  }, []);

  useEffect(() => {
    if (!onHome) {
      setActiveSection(null);
      return;
    }
    // A dozen position reads per scroll event is cheap; a trailing check catches the final position.
    // (Not requestAnimationFrame: browsers may delay it, which made the underline lag.)
    let trailing = 0;
    const onScroll = () => {
      spy();
      window.clearTimeout(trailing);
      trailing = window.setTimeout(spy, 120);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    spy();
    return () => {
      window.clearTimeout(trailing);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, [onHome, spy]);

  const goToSection = useCallback((id: string, smooth = true) => {
    document.body.style.overflow = ""; // the mobile menu may still be closing
    lockRef.current?.();
    lockRef.current = () => {}; // set before scrolling: an instant jump finishes synchronously
    setActiveSection(SECTIONS.includes(id as (typeof SECTIONS)[number]) ? id : null);
    const cancel = scrollToSection(id, {
      smooth,
      onDone: () => {
        lockRef.current = null;
        spy();
      },
    });
    if (!cancel) {
      lockRef.current = null;
      return false;
    }
    if (lockRef.current) {
      lockRef.current = () => {
        cancel();
        lockRef.current = null;
      };
    }
    return true;
  }, [spy]);

  // Arriving on the homepage with a #section (from another page, a reload or the back button).
  useEffect(() => {
    if (!onHome) return;
    const land = () => {
      const id = decodeURIComponent(window.location.hash.slice(1));
      if (id) goToSection(id, false);
    };
    let cancelled = false;
    // After fonts settle the layout; a timer rather than a frame, which a background tab may hold back.
    (document.fonts?.ready ?? Promise.resolve()).then(() => window.setTimeout(() => !cancelled && land(), 0));
    window.addEventListener("hashchange", land);
    return () => {
      cancelled = true;
      window.removeEventListener("hashchange", land);
    };
  }, [onHome, goToSection]);

  // Any in-page link on the homepage (#x or /#x), not just the tabs. Capture
  // phase, so it runs before Next's Link (which would jump without the offset).
  useEffect(() => {
    if (!onHome) return;
    const onClick = (e: globalThis.MouseEvent) => {
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as HTMLElement).closest?.("a");
      if (a?.closest("[data-site-header]")) return; // the tabs handle themselves
      const href = a?.getAttribute("href");
      const m = href?.match(/^\/?#([\w-]+)$/);
      if (!m || m[1] === "main" || !document.getElementById(m[1])) return;
      e.preventDefault();
      setOpen(false);
      window.history.replaceState(window.history.state, "", `#${m[1]}`);
      goToSection(m[1]);
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, [onHome, goToSection]);

  const tabProps = (item: (typeof publicNav)[number]) => {
    if (onHome) {
      return {
        href: `/#${item.section}`,
        "aria-current": activeSection === item.section ? ("true" as const) : undefined,
        onClick: (e: MouseEvent<HTMLAnchorElement>) => {
          if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
          e.preventDefault();
          setOpen(false);
          window.history.replaceState(window.history.state, "", `#${item.section}`);
          goToSection(item.section);
        },
      };
    }
    const current = pathname === item.href || pathname.startsWith(`${item.href}/`);
    return { href: item.href, "aria-current": current ? ("page" as const) : undefined };
  };

  return (
    <header className={styles.header} data-site-header>
      <div className={`ve-container ${styles.headerInner}`}>
        <Link href="/" className={styles.brand} aria-label="Village Explorers home">
          {/* Approved logo A, horizontal lockup. Synced from ../logo; never redrawn. */}
          <img src="/brand/ve-horizontal-color.svg" alt="" width={302} height={64} className={styles.logo} />
        </Link>

        <nav className={styles.desktopNav} aria-label="Main">
          <ul>
            {publicNav.map((item) => (
              <li key={item.href}>
                <Link {...tabProps(item)} scroll={!onHome}>{item.label}</Link>
              </li>
            ))}
          </ul>
        </nav>

        <div className={styles.headerActions}>
          <Link href="/sign-in" className={styles.signIn} aria-current={pathname === "/sign-in" ? "page" : undefined}>
            Sign In
          </Link>
          <Link href={join.href} className={`ve-btn ve-btn--small ${styles.headerCta}`} aria-current={pathname === join.href ? "page" : undefined}>
            {join.label}
          </Link>
          <button
            ref={toggleRef}
            type="button"
            className={styles.menuButton}
            aria-expanded={open}
            aria-controls="mobile-menu"
            onClick={() => setOpen((v) => !v)}
          >
            <span className={styles.menuIcon} data-open={open} aria-hidden="true">
              <span />
              <span />
              <span />
            </span>
            <span>{open ? "Close" : "Menu"}</span>
          </button>
        </div>
      </div>

      <div id="mobile-menu" ref={panelRef} className={styles.mobilePanel} hidden={!open}>
        <nav aria-label="Main (mobile)" className="ve-container">
          <ul className={styles.mobileList}>
            {publicNav.map((item) => (
              <li key={item.href}>
                <Link {...tabProps(item)} scroll={!onHome}>{item.label}</Link>
              </li>
            ))}
          </ul>
          <div className={styles.mobileActions}>
            <Link href={join.href} className="ve-btn">
              {join.label}
            </Link>
            <Link href="/sign-in" className="ve-btn ve-btn--secondary">
              Sign In
            </Link>
          </div>
        </nav>
      </div>
    </header>
  );
}
