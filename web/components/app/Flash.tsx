/** Result of the last action, carried in the URL as ?ok= or ?error= (never personal data). */
export function Flash({ ok, error }: { ok?: string; error?: string }) {
  if (error) return <p className="ve-flash ve-flash--error" role="alert">{error}</p>;
  // A new key each time, so saving the same thing twice is announced twice.
  if (ok) return <p key={crypto.randomUUID()} className="ve-flash ve-flash--ok" role="status">{ok}</p>;
  return null;
}
