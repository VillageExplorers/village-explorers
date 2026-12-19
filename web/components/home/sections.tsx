import Link from "next/link";
import { Section, SectionHead } from "@/components/ui/Section";
import { WoodlandScene, Vignette, Sprig, Trail } from "@/components/illustrations/Woodland";
import { faqs, founders, hero, join, membershipIncludes, philosophy, steps } from "@/content/site";
import { HeroDiscovery } from "./HeroDiscovery";
import styles from "./home.module.css";
import { Leafy } from "@/components/ui/Leafy";

/* ---------- Hero ---------- */
export function Hero() {
  return (
    <section className={`ve-ground-parchment ${styles.hero}`} aria-labelledby="hero-title" data-hero>
      <div className={`ve-container ${styles.heroGrid}`}>
        <div className={styles.heroCopy} data-hero-copy>
          <p className="ve-eyebrow">{hero.eyebrow}</p>
          <h1 id="hero-title" className="ve-display">
            {hero.line1}
            <br />
            <em>{hero.line2}</em>
          </h1>
          <p className="ve-lede">{hero.lede}</p>
          <div className="ve-actions">
            <Leafy arrangement="a">
              <Link href={hero.primary.href} className="ve-btn">
                {hero.primary.label}
              </Link>
            </Leafy>
            <Leafy arrangement="b">
              <Link href={hero.secondary.href} className="ve-btn ve-btn--secondary">
                {hero.secondary.label}
              </Link>
            </Leafy>
          </div>
        </div>

        <div className={styles.heroArt}>
          <WoodlandScene className={styles.scene} />
          <HeroDiscovery />
        </div>
      </div>
    </section>
  );
}

/* ---------- Philosophy ---------- */
const vignettes = ["question", "drawer", "village", "ways"] as const;

export function Philosophy({ asPage = false }: { asPage?: boolean }) {
  return (
    <Section id="philosophy" ground="sage" hill={asPage ? undefined : 1} labelledBy="philosophy-title">
      <SectionHead
        as={asPage ? "h1" : "h2"}
        eyebrow="How we think about learning"
        titleId="philosophy-title"
        center
        title={
          <>
            Little Adventures. <em>Big discoveries.</em>
          </>
        }
        lede="Young children learn by doing, wondering and repeating. Our job is to make that easy to do at home, in the time families really have."
      />
      <ol className={styles.philosophy}>
        {philosophy.map((p, i) => (
          <li key={p.title} className={styles.stop}>
            <div className={styles.vignette}>
              <Vignette kind={vignettes[i]} />
            </div>
            <h3 className="ve-h3">{p.title}</h3>
            <p className="ve-muted">{p.body}</p>
          </li>
        ))}
      </ol>
    </Section>
  );
}

/* ---------- How it works ---------- */
export function HowItWorks({ asPage = false }: { asPage?: boolean }) {
  return (
    <Section id="how-it-works" ground="parchment" hill={asPage ? undefined : 2} labelledBy="how-title">
      <div className={styles.howGrid}>
        <SectionHead
          as={asPage ? "h1" : "h2"}
          eyebrow="How it works"
          titleId="how-title"
          title={
            <>
              A week with us, <em>in three steps</em>
            </>
          }
          lede="No logins to juggle and no lesson plans to write. You tell us about your family once, then a little more each week."
        />
        <div className={styles.stepsWrap}>
        <svg className={styles.stepsTrail} viewBox="0 0 24 400" preserveAspectRatio="none" aria-hidden="true" focusable="false">
          <Trail d="M12 8V392" width={5} gap={14} />
        </svg>
        <ol className={styles.steps}>
          {steps.map((s, i) => (
            <li key={s.title} className={styles.step}>
              <span className={styles.stepNum} aria-hidden="true">
                {i + 1}
              </span>
              <div>
                <h3 className="ve-h3">
                  <span className="ve-sr-only">Step {i + 1}: </span>
                  {s.title}
                </h3>
                <p className="ve-muted">{s.body}</p>
              </div>
            </li>
          ))}
        </ol>
        </div>
      </div>
    </Section>
  );
}

/* ---------- Founders ---------- */
export function Founders({ asPage = false }: { asPage?: boolean }) {
  return (
    <Section id="founders" ground="clay" hill={asPage ? undefined : 3} time={asPage ? undefined : "dusk"} clouds={!asPage} labelledBy="founders-title">
      <SectionHead
        as={asPage ? "h1" : "h2"}
        eyebrow="Meet the founders"
        titleId="founders-title"
        title={
          <>
            Hello from <em>Bianca and Alex</em>
          </>
        }
        lede={founders.mission}
      />
      <div className={styles.founderPair}>
        {founders.people.map((f) => (
          <article key={f.name} className={styles.founder} aria-labelledby={`founder-${f.first}`}>
            <figure className={styles.portrait}>
              <img
                className={styles.photo}
                src={f.photo}
                alt={`Portrait of ${f.name}`}
                width={640}
                height={800}
                loading={asPage ? "eager" : "lazy"}
                decoding="async"
              />
            </figure>
            <div className={styles.founderCopy}>
              <h3 id={`founder-${f.first}`} className="ve-h3">
                {f.name}
              </h3>
              <p className={styles.founderRole}>{f.role}</p>
              <ul className={styles.strengths} aria-label={`${f.first}'s background`}>
                {f.strengths.map((s) => (
                  <li key={s} className="ve-badge ve-badge--clay">
                    {s}
                  </li>
                ))}
              </ul>
              {(asPage ? f.bio : f.bio.slice(0, 1)).map((p) => (
                <p key={p.slice(0, 24)} className={styles.bio}>
                  {p}
                </p>
              ))}
            </div>
          </article>
        ))}
      </div>
      {!asPage ? (
        <p className={styles.foundersMore}>
          <Link href="/founders" className="ve-textlink ve-textlink--solo">
            Read Bianca and Alex&apos;s full stories
          </Link>
        </p>
      ) : null}
    </Section>
  );
}

/* ---------- Membership preview ---------- */
export function MembershipPreview({ asPage = false }: { asPage?: boolean }) {
  return (
    <Section id="memberships" ground="parchment" hill={asPage ? undefined : 1} time={asPage ? undefined : "dusk"} labelledBy="membership-title">
      <div className={styles.memberGrid}>
        <div className={styles.memberIntro}>
        <SectionHead
          as={asPage ? "h1" : "h2"}
          eyebrow="Memberships"
          titleId="membership-title"
          title={
            <>
              One membership, <em>the whole village</em>
            </>
          }
          lede="Every membership covers your child's weekly plan and everyone who helps care for them."
        />
        <p className={styles.memberNote}>Plans and pricing are being finalised, so nothing can be bought yet. {join.note}</p>
        </div>
        <div className={`ve-card ${styles.memberCard}`}>
          <h3 className="ve-h3">Every membership includes</h3>
          <ul className={styles.includes}>
            {membershipIncludes.map((item) => (
              <li key={item}>
                <Sprig className={styles.tick} color="var(--ve-sage-ink)" />
                {item}
              </li>
            ))}
          </ul>
          <div className={`ve-actions ${styles.memberActions}`}>
            <Leafy arrangement="c">
              <Link href={join.href} className="ve-btn">
                {join.label}
              </Link>
            </Leafy>
            {!asPage ? (
              <Link href="/memberships" className="ve-textlink ve-textlink--solo">
                About memberships
              </Link>
            ) : null}
          </div>
        </div>
      </div>
    </Section>
  );
}

/* ---------- FAQ ---------- */
export function Faq({ asPage = false, limit }: { asPage?: boolean; limit?: number }) {
  const items = limit ? faqs.slice(0, limit) : faqs;
  return (
    <Section id="faq" ground="sage" hill={asPage ? undefined : 2} time={asPage ? undefined : "dusk"} labelledBy="faq-title">
      <div className={styles.faqGrid}>
        <SectionHead
          as={asPage ? "h1" : "h2"}
          eyebrow="Questions families ask"
          titleId="faq-title"
          title={
            <>
              Good <em>questions</em>
            </>
          }
          lede={
            !asPage ? (
              <>
                More answers on the <Link href="/faq" className="ve-textlink">FAQ page</Link>.
              </>
            ) : undefined
          }
        />
        <div className={styles.faqList}>
          {items.map((f) => (
            <details key={f.q} className={styles.faqItem}>
              <summary>
                <span>{f.q}</span>
                <span className={styles.faqIcon} aria-hidden="true" />
              </summary>
              <p>{f.a}</p>
            </details>
          ))}
        </div>
      </div>
    </Section>
  );
}

/* ---------- Closing call to action ---------- */
export function InquiryCta() {
  return (
    <Section ground="forest" hill={3} labelledBy="cta-title" className={styles.cta}>
      <div className={styles.ctaInner}>
        <h2 id="cta-title" className="ve-h2">
          Tell us about <em>your explorer</em>
        </h2>
        <p className="ve-lede">
          Joining starts with a few questions about your family&apos;s week. No payment and no account yet: Bianca and Alex read every one and reply by email.
        </p>
        <div className="ve-actions">
          <Leafy arrangement="c" tones={["s", "f", "s", "f", "s"]}>
            <Link href={join.href} className="ve-btn ve-btn--honey">
              {join.label}
            </Link>
          </Leafy>
          <Leafy arrangement="a">
            <Link href="/sample-activities" className="ve-btn ve-btn--secondary">
              More sample activities
            </Link>
          </Leafy>
        </div>
      </div>
    </Section>
  );
}
