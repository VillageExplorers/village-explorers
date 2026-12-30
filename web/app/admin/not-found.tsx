import Link from "next/link";

export default function AdminNotFound() {
  return (
    <section className="ve-card ve-box ve-oops" aria-labelledby="nf-h">
      <h1 id="nf-h">This page isn&apos;t available</h1>
      <p>It may have been moved or removed, or it may belong to a family you&apos;re not assigned to.</p>
      <div className="ve-actions">
        <Link className="ve-btn" href="/admin">Go to the dashboard</Link>
        <Link className="ve-btn ve-btn--secondary" href="/admin/help">Get help</Link>
      </div>
    </section>
  );
}
