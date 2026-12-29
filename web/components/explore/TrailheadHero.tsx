import Link from "next/link";
import { hero, join, founders } from "@/content/site";
import { Leafy } from "@/components/ui/Leafy";
import styles from "./explore.module.css";
import { CloudHeadline, CloudPaint, HeroSky } from "./CloudSky";
import { Valley } from "@/components/journey/Valley";
import { Signpost } from "./Signpost";
import { CloudDeck } from "@/components/journey/CloudDeck";
import { Walk } from "@/components/journey/Walk";
import journey from "@/components/journey/journey.module.css";

/**
 * Welcome to the Village: the approved headline, sculpted from cloud, in a
 * sunlit sky over an illustrated trailhead. A wooden signpost in the meadow leads into the page; a short note from
 * Bianca and Alex puts trust in the first screen.
 */
export function TrailheadHero() {
  return (
    <section id="welcome" className={styles.trailhead} aria-labelledby="hero-title" data-hero>
      <CloudPaint />
      {/* The scene holds in the window while the page falls through the clouds to the valley. */}
      <div className={journey.track}>
        <div className={journey.stage} data-journey-stage>
          <div className={journey.daylight} aria-hidden="true" />
          <HeroSky />
          <Valley />
          {/* The same valley in 3D, once it has loaded (valley3d/stage.ts). */}
          <canvas className={journey.valley3d} data-valley3d aria-hidden="true" />
        </div>
      </div>
      <CloudDeck />
      <CloudDeck front />
      <div className={`ve-container ${styles.trailheadInner} ${journey.heroInner}`}>
        <div className={styles.trailheadCopy} data-hero-copy>
          <p className="ve-eyebrow">Welcome to the Village · {hero.eyebrow.toLowerCase()}</p>
          <CloudHeadline id="hero-title" text={`${hero.line1} ${hero.line2}`} />
          <p className="ve-lede">{hero.lede}</p>
          <div className="ve-actions">
            <Leafy arrangement="a">
              <Link href="#sample-activity" className="ve-btn">
                Build your explorer
              </Link>
            </Leafy>
            <Leafy arrangement="b">
              <Link href={join.href} className="ve-btn ve-btn--secondary">
                {join.label}
              </Link>
            </Leafy>
          </div>
        </div>

        {/* Staked into the front hill: the end of the walk (walkMotion.ts). */}
        <div className={journey.camp} data-camp>
          <Signpost className={styles.signpost} />

          <aside className={styles.founderNote} aria-label="A note from the founders" data-hero-card>
            <div className={styles.founderFaces} aria-hidden="true">
              {founders.people.map((f) => (
                <img key={f.first} src={f.photo} alt="" width={96} height={120} />
              ))}
            </div>
            <p>
              We plan every week ourselves and adapt each activity so more children can join in. We&apos;re both fluent in American Sign Language.
            </p>
            <p className={styles.signature}>Bianca &amp; Alex</p>
          </aside>
        </div>
      </div>
      <Walk />
    </section>
  );
}
