import { Section } from "@/components/ui/Section";
import { Vignette } from "@/components/illustrations/Woodland";
import { philosophy } from "@/content/site";
import styles from "./explore.module.css";

const kinds = ["question", "drawer", "village", "ways"] as const;

/**
 * Little Adventures: the approved philosophy, word for word, set as an
 * editorial spread. "Their own way" leads, because adapting every activity
 * so more children can join in is what sets Village Explorers apart.
 */
export function LittleAdventures() {
  const lead = philosophy[3];
  const rest = philosophy.slice(0, 3);
  return (
    <Section id="philosophy" ground="parchment" hill={2} time="morning" clouds labelledBy="philosophy-title">
      <div className={styles.adventures}>
        <header className={styles.adventuresHead}>
          <p className="ve-eyebrow">How we think about learning</p>
          <h2 id="philosophy-title" className="ve-h2">
            Little Adventures. <em>Big discoveries.</em>
          </h2>
          <p className="ve-lede">Young children learn by doing, wondering and repeating. Our job is to make that easy to do at home, in the time families really have.</p>
        </header>
        <figure className={styles.adventureLead}>
          <div className={styles.adventureArt}>
            <Vignette kind="ways" />
          </div>
          <figcaption>
            <h3 className="ve-h2">{lead.title}</h3>
            <p>{lead.body}</p>
            <p className={styles.adventureAside}>Bianca and Alex adapt activities for children with disabilities and different learning needs, and both use American Sign Language.</p>
          </figcaption>
        </figure>
        <ol className={styles.adventureStops}>
          {rest.map((p, i) => (
            <li key={p.title}>
              <div className={styles.adventureMini}>
                <Vignette kind={kinds[i]} />
              </div>
              <div>
                <h3 className="ve-h3">{p.title}</h3>
                <p className="ve-muted">{p.body}</p>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </Section>
  );
}
