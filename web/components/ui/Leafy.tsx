import type { ReactNode } from "react";

/*
  Botanical hover for prominent public calls to action only (not portal or
  admin controls, not navigation). Wraps one .ve-btn; on hover (mouse or
  trackpad) or keyboard focus, 3-5 small leaves grow from behind its edges.
  Pure SVG and CSS (styles/components.css, "Leaf hover"); no script.
  Approved from review/leaf-buttons/index.html.
*/

type Arrangement = "a" | "b" | "c";
type Tone = "f" | "s" | "h"; // forest, sage, honey

// Colours per arrangement: mostly forest and sage, honey now and then.
const tones: Record<Arrangement, Tone[]> = {
  a: ["f", "s", "s", "h"],
  b: ["s", "f", "s"],
  c: ["f", "s", "f", "s", "f"],
};

function Leaf({ tone }: { tone: Tone }) {
  return (
    <svg className={`ve-leaf ve-leaf--${tone}`} viewBox="0 0 20 36" focusable="false">
      <path d="M10 33 C3.2 26.5 1.6 14.5 10 1.5 C18.4 14.5 16.8 26.5 10 33 Z" fill="currentColor" />
      <path className="ve-leaf__stem" d="M10 32 V36" />
      <path
        className="ve-leaf__vein"
        d="M10 31 V6 M10 25 L5.4 20.6 M10 25 L14.6 20.6 M10 18.6 L6.2 14.8 M10 18.6 L13.8 14.8 M10 12.4 L7.6 9.8 M10 12.4 L12.4 9.8"
      />
    </svg>
  );
}

export function Leafy({ arrangement = "a", tones: override, children }: { arrangement?: Arrangement; tones?: Tone[]; children: ReactNode }) {
  const list = override ?? tones[arrangement];
  return (
    <span className={`ve-leafy ve-leafy--${arrangement}`}>
      {children}
      <span className="ve-leaves" aria-hidden="true">
        {list.map((tone, i) => (
          <Leaf key={i} tone={tone} />
        ))}
      </span>
    </span>
  );
}
