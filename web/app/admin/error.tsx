"use client";

import { useEffect } from "react";

export default function AdminError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => { console.error(error); }, [error]);
  return (
    <section className="ve-card ve-box ve-oops" aria-labelledby="er-h">
      <h1 id="er-h">Something went wrong</h1>
      <p>This page couldn&apos;t be shown. If you were saving something, check whether it was saved before you try again.</p>
      {error.digest && <p className="ve-meta">If it keeps happening, give the technical administrator this code: {error.digest}</p>}
      <div className="ve-actions">
        <button type="button" className="ve-btn" onClick={reset}>Try again</button>
        <a className="ve-btn ve-btn--secondary" href="/admin">Go to the dashboard</a>
      </div>
    </section>
  );
}
