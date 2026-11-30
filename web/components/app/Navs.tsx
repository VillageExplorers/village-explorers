"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const isOn = (path: string, href: string, exact?: boolean) => (exact ? path === href : path === href || path.startsWith(href + "/"));

const Unread = ({ n }: { n: number }) =>
  n > 0 ? <span className="ve-badge" data-testid="nav-unread"><span aria-hidden="true">{n > 99 ? "99+" : n}</span><span className="ve-sr-only">{`, ${n} unread`}</span></span> : null;

export function AdminNav({ admin, unread = 0 }: { admin: boolean; unread?: number }) {
  const path = usePathname();
  const items = [
    { href: "/admin", label: "Today", exact: true },
    { href: "/admin/families", label: "Families" },
    { href: "/admin/messages", label: "Messages" },
    { href: "/admin/forms", label: "Forms & documents" },
    { href: "/admin/library", label: "Learning library" },
    { href: "/admin/feedback", label: "Caregiver feedback" },
    ...(admin ? [{ href: "/admin/inquiries", label: "Inquiries" }, { href: "/admin/operations", label: "Operations" }] : []),
    { href: "/admin/account", label: "Account" },
  ];
  return (
    <nav className="ve-admin-nav" aria-label="Admin">
      <ul>
        {items.map((i) => (
          <li key={i.href}>
            <Link href={i.href} aria-current={isOn(path, i.href, i.exact) ? "page" : undefined}>
              {i.label}
              {i.href === "/admin/messages" && <Unread n={unread} />}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

const Icon = ({ d }: { d: string }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={d} />
  </svg>
);

export function FamilyNav({ defaultChildId, unread = 0 }: { defaultChildId: string | null; unread?: number }) {
  const path = usePathname();
  const childId = path.match(/^\/portal\/children\/([0-9a-f-]{36})/)?.[1] ?? defaultChildId;
  const base = childId ? `/portal/children/${childId}` : "/portal";
  const items = [
    { href: childId ? base : "/portal", label: "Today", exact: true, d: "M4 11l8-7 8 7v9a1 1 0 0 1-1 1h-5v-6h-4v6H5a1 1 0 0 1-1-1z" },
    { href: childId ? `${base}/tracker` : "/portal", label: "Tracker", d: "M4 19c4-1 5-6 8-6s4 3 8 2M5 8a2 2 0 1 0 0-.01M12 6a2 2 0 1 0 0-.01M19 9a2 2 0 1 0 0-.01" },
    { href: childId ? `${base}/check-in` : "/portal", label: "Check-in", d: "M9 11l2 2 4-4M5 4h14v16H5z" },
    { href: "/portal/messages", label: "Messages", d: "M5 4h14v12H9l-4 4zM9 9h6M9 12h4" },
    { href: "/portal/forms", label: "Forms", d: "M7 3h7l5 5v13H7zM14 3v5h5M10 13h6M10 17h6" },
    { href: "/portal/account", label: "Account", d: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21c1-4 4-6 8-6s7 2 8 6" },
  ];
  return (
    <nav className="ve-family-nav" aria-label="Family portal">
      <ul>
        {items.map((i) => (
          <li key={i.label}>
            <Link href={i.href} aria-current={isOn(path, i.href, i.exact) ? "page" : undefined}>
              <Icon d={i.d} />
              {i.label}
              {i.href === "/portal/messages" && <Unread n={unread} />}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
