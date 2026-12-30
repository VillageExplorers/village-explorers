"use client";

import { useRef, useState, type KeyboardEvent } from "react";
import { Section } from "@/components/ui/Section";
import { PARTICIPATION } from "@/lib/lesson";
import { previewPermissions, sampleWeek, tableCards } from "@/content/explore";
import styles from "./explore.module.css";

// Same tabs and icons as the family portal's bottom bar (components/app/Navs.tsx).
const tabs = [
  { id: "today", label: "Today", d: "M4 11l8-7 8 7v9a1 1 0 0 1-1 1h-5v-6h-4v6H5a1 1 0 0 1-1-1z", why: "Everyone on the plan sees the same week: parents in two homes, the nanny, grandparents." },
  { id: "check", label: "Check-in", d: "M9 11l2 2 4-4M5 4h14v16H5z", why: "Takes under a minute. Bianca and Alex use it to adapt next week." },
  { id: "table", label: "Table", d: "M3 10h18M5 10v9M19 10v9M8 6c0-1.5 1.8-2 4-2s4 .5 4 2", why: "A new dinner card every week, plus printable decks for a phone-free meal." },
  { id: "messages", label: "Messages", d: "M5 4h14v12H9l-4 4zM9 9h6M9 12h4", why: "Real people answer: the Village Explorers team." },
  { id: "more", label: "More", d: "M5 12h.01M12 12h.01M19 12h.01", why: "You decide what each caregiver can see. These are the portal's real permission settings." },
] as const;

/**
 * Inside Your Village: a fictional family's portal, for looking around before
 * joining. It mirrors the real family portal's layout and wording; it is not
 * connected to it and nothing is saved.
 */
export function InsideYourVillage() {
  const [i, setI] = useState(0);
  const [sent, setSent] = useState(false);
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const onKey = (e: KeyboardEvent) => {
    const last = tabs.length - 1;
    const n = ["ArrowRight", "ArrowDown"].includes(e.key) ? (i + 1) % tabs.length : ["ArrowLeft", "ArrowUp"].includes(e.key) ? (i + last) % tabs.length : e.key === "Home" ? 0 : e.key === "End" ? last : null;
    if (n === null) return;
    e.preventDefault();
    setI(n);
    refs.current[n]?.focus();
  };
  const t = tabs[i];
  const card = tableCards[1];

  return (
    <Section id="inside" ground="forest" hill={3} time="dusk" labelledBy="inside-title">
      <div className={styles.inside}>
        <header className={styles.insideHead}>
          <p className="ve-eyebrow">Inside your village</p>
          <h2 id="inside-title" className="ve-h2">
            Take a look <em>inside</em>
          </h2>
          <p className="ve-lede">This is a fictional family&apos;s portal: Juniper, age 4, with a nanny and a grandparent on the same plan. Tap around. Nothing is saved.</p>
          <p className={styles.insideWhy} aria-live="polite">
            <strong>{t.label}:</strong> {t.why}
          </p>
        </header>

        <div className={styles.phone} data-no-tilt>
          <div className={styles.phoneBar}>
            <img src="/brand/ve-horizontal-color.svg" alt="" width={120} height={26} />
            <span className="ve-badge ve-badge--honey">Preview</span>
          </div>
          <div className={styles.phoneMain} role="tabpanel" id="inside-panel" aria-labelledby={`inside-tab-${t.id}`} tabIndex={0}>
            {t.id === "today" && (
              <>
                <div>
                  <p className="ve-eyebrow">Juniper&apos;s week</p>
                  <h3 className="ve-h3">{sampleWeek.theme}</h3>
                </div>
                <div className={styles.coming}>
                  <p className="ve-eyebrow">Coming up on Wed</p>
                  <h4>Cloud in a Jar</h4>
                  <p>20 minutes · Science · made for Juniper</p>
                  <button type="button" className="ve-btn ve-btn--honey ve-btn--small" onClick={() => setI(1)}>
                    Check in on it
                  </button>
                </div>
                <div className={styles.pcard}>
                  <h4>The whole week</h4>
                  <ul className={styles.prows}>
                    {sampleWeek.days.map((d, n) => (
                      <li key={d.short}>
                        <span className={styles.pday}>{d.short}</span>
                        <span>
                          <strong>{d.title.replace("Around the Table: ", "")}</strong>
                          <small>
                            {d.who} · {d.minutes} min
                          </small>
                        </span>
                        {n < 2 ? <span className="ve-badge">Done</span> : <span />}
                      </li>
                    ))}
                  </ul>
                </div>
                <div className={styles.pcard}>
                  <h4>Juniper loves</h4>
                  <p className={styles.loves}>
                    <span className="ve-badge">puddles</span> <span className="ve-badge">snails</span> <span className="ve-badge">building towers</span>
                  </p>
                </div>
              </>
            )}
            {t.id === "check" && (
              <>
                <div>
                  <p className="ve-eyebrow">Check-in</p>
                  <h3 className="ve-h3">How did Cloud in a Jar go?</h3>
                </div>
                <fieldset className={`${styles.pcard} ${styles.opts}`}>
                  <legend className="ve-sr-only">How it went</legend>
                  {Object.entries(PARTICIPATION).map(([id, label], n) => (
                    <label key={id} className={styles.opt}>
                      <input type="radio" name="preview-part" defaultChecked={n === 0} onChange={() => setSent(false)} />
                      <span>{label}</span>
                    </label>
                  ))}
                  <button type="button" className="ve-btn ve-btn--small" onClick={() => setSent(true)}>
                    Send check-in
                  </button>
                  <p className={styles.quiet} aria-live="polite">
                    {sent ? "Preview only: nothing was sent. In the portal, Bianca and Alex would see this tonight." : ""}
                  </p>
                </fieldset>
              </>
            )}
            {t.id === "table" && (
              <>
                <div>
                  <p className="ve-eyebrow">For the whole family</p>
                  <h3 className="ve-h3">Around the Table</h3>
                </div>
                <div className={`${styles.pcard} ${styles.pcardClay}`}>
                  <h4>This week&apos;s card</h4>
                  <p className={styles.prompt}>{card.prompt}</p>
                  <p className={styles.quiet}>
                    <strong>Little ones can join:</strong> {card.toddler}
                  </p>
                </div>
              </>
            )}
            {t.id === "messages" && (
              <>
                <div>
                  <p className="ve-eyebrow">Messages</p>
                  <h3 className="ve-h3">The Village Explorers team</h3>
                </div>
                <p className={styles.msgThem}>
                  <small>Village Explorers team · Mon</small>
                  Juniper&apos;s rain week is ready! You mentioned she loves pouring, so Wednesday has plenty of it.
                </p>
                <p className={styles.msgMe}>
                  <small>You · Mon</small>
                  She&apos;s going to love that. Can Grandpa do Tuesday&apos;s?
                </p>
                <p className={styles.msgThem}>
                  <small>Village Explorers team · Mon</small>
                  Of course. He&apos;s on the plan, so he&apos;ll see it in his own login.
                </p>
              </>
            )}
            {t.id === "more" && (
              <>
                <div>
                  <p className="ve-eyebrow">Caregivers</p>
                  <h3 className="ve-h3">The nanny can…</h3>
                </div>
                <ul className={`${styles.pcard} ${styles.perms}`}>
                  {previewPermissions.map(([label, on]) => (
                    <li key={label}>
                      <span>{label}</span>
                      <i data-on={on} role="img" aria-label={on ? "allowed" : "not allowed"} />
                    </li>
                  ))}
                </ul>
                <p className={styles.quiet}>Also here: forms and documents, photos, Picky Eater Corner, On the Go and colouring pages.</p>
              </>
            )}
          </div>
          <div className={styles.phoneNav} role="tablist" aria-label="Portal preview" onKeyDown={onKey}>
            {tabs.map((tab, n) => (
              <button
                key={tab.id}
                ref={(el) => {
                  refs.current[n] = el;
                }}
                type="button"
                role="tab"
                id={`inside-tab-${tab.id}`}
                aria-controls="inside-panel"
                aria-selected={n === i}
                tabIndex={n === i ? 0 : -1}
                onClick={() => setI(n)}
              >
                <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                  <path d={tab.d} />
                </svg>
                {tab.label}
              </button>
            ))}
          </div>
        </div>
      </div>
      <p className={styles.sampleNote}>A fictional family. The preview mirrors the family portal&apos;s layout and doesn&apos;t connect to it.</p>
    </Section>
  );
}
