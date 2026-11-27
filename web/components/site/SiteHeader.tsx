"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { publicNav } from "@/content/site";
import styles from "./site.module.css";

export function SiteHeader() {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const toggleRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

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

  const isCurrent = (href: string) => pathname === href;

  return (
    <header className={styles.header}>
      <div className={`ve-container ${styles.headerInner}`}>
        <Link href="/" className={styles.brand} aria-label="Village Explorers home">
          {/* Approved logo A, horizontal lockup. Synced from ../logo; never redrawn. */}
          <img src="/brand/ve-horizontal-color.svg" alt="" width={302} height={64} className={styles.logo} />
        </Link>

        <nav className={styles.desktopNav} aria-label="Main">
          <ul>
            {publicNav.map((item) => (
              <li key={item.href}>
                <Link href={item.href} aria-current={isCurrent(item.href) ? "page" : undefined}>
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <div className={styles.headerActions}>
          <Link href="/sign-in" className={styles.signIn} aria-current={isCurrent("/sign-in") ? "page" : undefined}>
            Sign In
          </Link>
          <Link href="/inquiry" className={`ve-btn ve-btn--small ${styles.headerCta}`}>
            Family Inquiry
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
                <Link href={item.href} aria-current={isCurrent(item.href) ? "page" : undefined}>
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
          <div className={styles.mobileActions}>
            <Link href="/inquiry" className="ve-btn">
              Tell Me About Your Family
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
