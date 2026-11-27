import type { ReactNode } from "react";
import { Section } from "@/components/ui/Section";

/** Centered sign-in card on the public site shell. */
export function AuthCard({ eyebrow, title, lede, children, footer }: {
  eyebrow?: string; title: string; lede?: ReactNode; children: ReactNode; footer?: ReactNode;
}) {
  return (
    <Section ground="sage" labelledBy="auth-title">
      <div className="ve-container">
        <div className="ve-card ve-auth">
          {eyebrow && <p className="ve-eyebrow">{eyebrow}</p>}
          <h1 id="auth-title" className="ve-h2">{title}</h1>
          {lede && <div className="ve-muted">{lede}</div>}
          {children}
          {footer && <div className="ve-auth-foot">{footer}</div>}
        </div>
      </div>
    </Section>
  );
}
