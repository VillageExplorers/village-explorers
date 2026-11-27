import Link from "next/link";
import { familyLinks, publicNav } from "@/content/site";
import { Hill } from "@/components/illustrations/Woodland";
import styles from "./site.module.css";

export function SiteFooter() {
  return (
    <footer className={`ve-ground-forest ${styles.footer}`}>
      <Hill fill="var(--ve-forest)" variant={3} />
      <div className={`ve-container ${styles.footerInner}`}>
        <div className={styles.footerBrand}>
          {/* Approved logo A, dark-background lockup. */}
          <img src="/brand/ve-horizontal-reversed.svg" alt="Village Explorers" width={302} height={64} className={styles.footerLogo} />
          <p>Playful learning that fits your family&apos;s week.</p>
        </div>
        <nav aria-label="Footer: explore" className={styles.footerCol}>
          <h2>Explore</h2>
          <ul>
            {publicNav.map((item) => (
              <li key={item.href}>
                <Link href={item.href}>{item.label}</Link>
              </li>
            ))}
          </ul>
        </nav>
        <nav aria-label="Footer: families" className={styles.footerCol}>
          <h2>Families</h2>
          <ul>
            {familyLinks.map((item) => (
              <li key={item.href}>
                <Link href={item.href}>{item.label}</Link>
              </li>
            ))}
          </ul>
        </nav>
      </div>
      <div className={`ve-container ${styles.footerBase}`}>
        <span>© {new Date().getFullYear()} Village Explorers</span>
        <span>This site is in development. Family accounts and memberships are not open yet.</span>
      </div>
    </footer>
  );
}
