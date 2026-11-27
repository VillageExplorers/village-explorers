import Link from "next/link";

/** Shown for authenticated areas that are not built yet. Renders no family data. */
export function AreaPlaceholder({ area, sections }: { area: string; sections: string[] }) {
  return (
    <main id="main" className="ve-section ve-ground-sage" style={{ minHeight: "100vh" }}>
      <div className="ve-container" style={{ display: "grid", gap: "1.5rem", maxWidth: "44rem" }}>
        <img src="/brand/ve-horizontal-color.svg" alt="Village Explorers" width={302} height={64} style={{ width: 180, height: "auto" }} />
        <p className="ve-eyebrow">Not built yet</p>
        <h1 className="ve-h2">{area}</h1>
        <p className="ve-lede">
          This area needs secure sign-in, role-based permissions and reviewed privacy controls before it can be built. It is
          reserved here so the route structure is in place.
        </p>
        <div className="ve-panel" style={{ padding: "1.25rem 1.5rem" }}>
          <h2 className="ve-label" style={{ fontFamily: "var(--ve-font-body)" }}>Planned sections</h2>
          <ul style={{ marginTop: "0.75rem", paddingLeft: "1.2rem", columns: "2 14rem" }}>
            {sections.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ul>
        </div>
        <Link href="/" className="ve-textlink">
          Back to the public site
        </Link>
      </div>
    </main>
  );
}
