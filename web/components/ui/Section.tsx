import type { ReactNode } from "react";
import { Hill, Seam, type SeamKind } from "@/components/illustrations/Woodland";
import { CloudSeam, type DayTime } from "@/components/storybook/DaySky";

type Ground = "parchment" | "sage" | "clay" | "honey" | "forest";

const groundFill: Record<Ground, string> = {
  parchment: "var(--ve-parchment)",
  sage: "var(--ve-sage-tint)",
  clay: "var(--ve-clay-tint)",
  honey: "var(--ve-honey-tint)",
  forest: "var(--ve-forest)",
};

type SectionProps = {
  id?: string;
  ground?: Ground;
  /** Curved hill edge rising into the previous section. Omit for the first section. */
  hill?: 1 | 2 | 3;
  /** A woodland edge instead of the hill: treeline, torn journal page or stepping stones. */
  seam?: SeamKind;
  labelledBy?: string;
  className?: string;
  /** The hour of the homepage's day this section stands for (light and shadows). */
  time?: DayTime;
  /** Rest a few of the hero's clouds on the top edge, lit for that hour. */
  clouds?: boolean;
  children: ReactNode;
};

/**
 * Page section with one of the four approved grounds. Neighbouring sections
 * should never share a ground; the hill marks the change instead of a line.
 */
export function Section({ id, ground = "parchment", hill, seam, labelledBy, className = "", time, clouds = false, children }: SectionProps) {
  return (
    <section id={id} aria-labelledby={labelledBy} className={`ve-section ve-ground-${ground} ${className}`} data-time={time}>
      {seam ? <Seam kind={seam} fill={groundFill[ground]} /> : hill ? <Hill fill={groundFill[ground]} variant={hill} /> : null}
      {clouds && time ? <CloudSeam time={time} /> : null}
      <div className="ve-container">{children}</div>
    </section>
  );
}

export function SectionHead({
  eyebrow,
  title,
  titleId,
  lede,
  center = false,
  as: As = "h2",
}: {
  eyebrow?: string;
  title: ReactNode;
  titleId: string;
  lede?: ReactNode;
  center?: boolean;
  as?: "h1" | "h2";
}) {
  return (
    <header className={`ve-section-head${center ? " ve-section-head--center" : ""}`}>
      {eyebrow ? <p className="ve-eyebrow">{eyebrow}</p> : null}
      <As id={titleId} className={As === "h1" ? "ve-display" : "ve-h2"}>
        {title}
      </As>
      {lede ? <p className="ve-lede">{lede}</p> : null}
    </header>
  );
}

export function Placeholder({ children }: { children: ReactNode }) {
  return (
    <p className="ve-placeholder">
      <span className="ve-sr-only">Placeholder: </span>
      {children}
    </p>
  );
}
