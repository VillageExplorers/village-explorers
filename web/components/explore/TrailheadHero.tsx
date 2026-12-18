import Link from "next/link";
import { hero, join, founders } from "@/content/site";
import { Leafy } from "@/components/ui/Leafy";
import styles from "./explore.module.css";
import { CloudHeadline, CloudPaint, SkyClouds, SkySun } from "./CloudSky";

/* Shapes from the woodland kit, drawn wide for a full-bleed landscape. */
function Tree({ x, y, s = 1, fill }: { x: number; y: number; s?: number; fill: string }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <g data-scene="tree">
        <rect x="-3" y="-6" width="6" height="26" rx="3" fill="#5b4a3a" />
        <path d="M0 -70C22 -70 34 -50 32 -30C40 -22 38 -4 22 0C14 6 -14 6 -22 0C-38 -4 -40 -22 -32 -30C-34 -50 -22 -70 0 -70Z" fill={fill} />
      </g>
    </g>
  );
}
function Pine({ x, y, s = 1, fill }: { x: number; y: number; s?: number; fill: string }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <g data-scene="tree">
        <path d="M0 -64L22 -24H12L28 4H-28L-12 -24H-22Z" fill={fill} />
        <rect x="-2.5" y="2" width="5" height="12" rx="2" fill="#5b4a3a" />
      </g>
    </g>
  );
}
function Leaf({ x, y, r, s, fill }: { x: number; y: number; r: number; s: number; fill: string }) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${r}) scale(${s})`}>
      <g data-scene="leaf">
        <path d="M0 0C-9 -10 -9 -26 0 -36C9 -26 9 -10 0 0Z" fill={fill} />
        <path d="M0 -2V-32" stroke="#f7f3e8" strokeWidth="1.4" strokeLinecap="round" opacity="0.7" />
      </g>
    </g>
  );
}

function Landscape() {
  return (
    <svg className={styles.landscape} viewBox="0 0 1440 520" preserveAspectRatio="xMidYMax slice" aria-hidden="true" focusable="false">
      <g data-scene="far">
        <path d="M0 300C220 230 430 214 640 250C860 288 1060 222 1440 190V520H0Z" fill="#dde7d4" />
        <Pine x={980} y={262} s={0.75} fill="#b9cbaa" />
        <Pine x={1020} y={254} s={0.6} fill="#b9cbaa" />
        <Pine x={1290} y={214} s={0.8} fill="#b9cbaa" />
        <Pine x={1330} y={208} s={0.6} fill="#b9cbaa" />
      </g>
      <g data-scene="mid">
        <path d="M0 368C260 312 500 322 760 352C1010 382 1200 330 1440 306V520H0Z" fill="#c9d8bd" />
        <Tree x={820} y={360} s={1} fill="var(--ve-sage)" />
        <Tree x={880} y={366} s={0.78} fill="#a9c098" />
        <Tree x={1210} y={330} s={1.15} fill="#7f9c70" />
        <Pine x={1380} y={318} s={1.05} fill="var(--ve-sage)" />
      </g>
      <g data-scene="near">
        <path d="M0 436C300 398 600 404 880 426C1080 442 1240 430 1440 414V520H0Z" fill="var(--ve-sage)" />
        <Tree x={1080} y={430} s={1.3} fill="var(--ve-forest)" />
        <Pine x={60} y={444} s={1.2} fill="var(--ve-forest)" />
        <g data-scene="trail">
          <path d="M700 520C740 480 820 452 880 430C950 404 1000 372 1040 330" fill="none" stroke="var(--ve-honey)" strokeWidth="8" strokeLinecap="round" strokeDasharray="0 19" />
          <path d="M1048 318C1068 292 1092 276 1118 262" fill="none" stroke="var(--ve-honey)" strokeWidth="5" strokeLinecap="round" strokeDasharray="0 13" />
        </g>
        <Leaf x={160} y={500} r={-30} s={0.8} fill="var(--ve-clay)" />
        <Leaf x={520} y={506} r={24} s={0.7} fill="var(--ve-honey)" />
        <Leaf x={1360} y={498} r={-14} s={0.7} fill="var(--ve-clay)" />
      </g>
    </svg>
  );
}

const posts = [
  { href: "#week", label: "See a week" },
  { href: "#table", label: "Pull up a chair" },
  { href: "#inside", label: "Peek inside" },
];

/**
 * Welcome to the Village: the approved headline, sculpted from cloud, in a
 * sunlit sky over an illustrated trailhead. Wooden signposts lead into the page; a short note from
 * Bianca and Alex puts trust in the first screen.
 */
export function TrailheadHero() {
  return (
    <section id="welcome" className={styles.trailhead} aria-labelledby="hero-title" data-hero>
      <CloudPaint />
      <SkySun />
      <SkyClouds />
      <Landscape />
      <div className={`ve-container ${styles.trailheadInner}`}>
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

        <nav className={styles.signpost} aria-label="Start exploring">
          <span className={styles.signpole} aria-hidden="true" />
          <ul>
            {posts.map((p) => (
              <li key={p.href}>
                <a href={p.href} className={styles.sign}>
                  {p.label}
                </a>
              </li>
            ))}
          </ul>
        </nav>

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
    </section>
  );
}
