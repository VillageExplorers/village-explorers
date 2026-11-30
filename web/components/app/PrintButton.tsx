"use client";

export function PrintButton({ label = "Print" }: { label?: string }) {
  return <button type="button" className="ve-btn ve-btn--small" onClick={() => window.print()}>{label}</button>;
}
