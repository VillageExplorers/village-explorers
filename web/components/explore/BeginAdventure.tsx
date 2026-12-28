import Link from "next/link";
import { Section } from "@/components/ui/Section";
import { Leafy } from "@/components/ui/Leafy";
import { join } from "@/content/site";
import { Walkers } from "@/components/journey/Walk";
import journey from "@/components/journey/journey.module.css";
import { NightSky } from "@/components/storybook/DaySky";
import styles from "./explore.module.css";

/** The end of the trail, and the end of the day: night falls, the lantern is lit, and one clear way to join. */
export function BeginAdventure() {
  return (
    <Section id="join" ground="forest" hill={3} time="night" clouds labelledBy="join-title" className="sb-nightfall">
      <NightSky />
      <div className={styles.begin}>
        <div className={journey.arrived}>
          {/* The two explorers from the hero, home at the end of the road. */}
          <svg className={journey.explorers} viewBox="-90 -206 180 216" aria-hidden="true" focusable="false">
            <Walkers />
          </svg>
          <svg className={styles.lantern} data-journey-end viewBox="0 0 120 160" aria-hidden="true" focusable="false">
            <circle cx="60" cy="96" r="54" fill="var(--ve-honey)" opacity="0.12" />
            <path d="M60 8v18" stroke="var(--ve-honey)" strokeWidth="4" strokeLinecap="round" />
            <path d="M44 40V28h32v12" fill="none" stroke="var(--ve-sage)" strokeWidth="5" strokeLinejoin="round" />
            <rect x="34" y="40" width="52" height="78" rx="12" fill="var(--ve-forest-deep)" stroke="var(--ve-sage)" strokeWidth="5" />
            <rect x="46" y="54" width="28" height="50" rx="8" fill="var(--ve-honey)" />
            <path d="M60 64c-6 8-6 18 0 26 6-8 6-18 0-26z" fill="#fff4cf" />
            <path d="M28 132c20-8 44-8 64 0" stroke="var(--ve-sage)" strokeWidth="5" strokeLinecap="round" fill="none" />
          </svg>
        </div>
        <h2 id="join-title" className="ve-h2">
          Begin your <em>adventure</em>
        </h2>
        <p className="ve-lede">Joining starts with a few questions about your family&apos;s week. There&apos;s no payment and no account yet. Bianca and Alex read every inquiry and reply by email.</p>
        <div className="ve-actions">
          <Leafy arrangement="c" tones={["s", "f", "s", "f", "s"]}>
            <Link href={join.href} className="ve-btn ve-btn--honey">
              {join.label}
            </Link>
          </Leafy>
          <Leafy arrangement="a">
            <Link href="#sample-activity" className="ve-btn ve-btn--secondary">
              Build another explorer
            </Link>
          </Leafy>
        </div>
        <p className={styles.beginSignIn}>
          Already a member? <Link href="/sign-in" className="ve-textlink">Sign in</Link>
        </p>
      </div>
    </Section>
  );
}
