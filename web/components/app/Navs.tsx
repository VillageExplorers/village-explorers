"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const isOn = (path: string, href: string, exact?: boolean) => (exact ? path === href : path === href || path.startsWith(href + "/"));

const Unread = ({ n }: { n: number }) =>
  n > 0 ? <span className="ve-badge" data-testid="nav-unread"><span aria-hidden="true">{n > 99 ? "99+" : n}</span><span className="ve-sr-only">{`, ${n} unread`}</span></span> : null;

/** The bell: unread notifications. */
export function Bell({ href, n }: { href: string; n: number }) {
  const path = usePathname();
  return (
    <Link href={href} className="ve-bell" aria-current={path === href ? "page" : undefined} data-testid="bell">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4zM10 20a2 2 0 0 0 4 0" />
      </svg>
      <span className="ve-sr-only">Notifications</span>
      {n > 0 && <span className="ve-badge" data-testid="bell-count"><span aria-hidden="true">{n > 99 ? "99+" : n}</span><span className="ve-sr-only">{`, ${n} unread`}</span></span>}
    </Link>
  );
}

type NavItem = { href: string; label: string; exact?: boolean };

/*
  Grouped for a founder, not a developer: the day-to-day work with families,
  the content families see, the business, then the technical side, which is
  kept apart and never opens family records by itself.
*/
export function AdminNav({ admin, owner = false, technical = false, unread = 0 }: { admin: boolean; owner?: boolean; technical?: boolean; unread?: number }) {
  const path = usePathname();
  const techOnly = technical && !admin;
  const groups: { label: string; items: NavItem[] }[] = techOnly ? [
    { label: "Technical", items: [{ href: "/admin/technical", label: "Health and support" }] },
    { label: "You", items: [{ href: "/admin/notifications", label: "Notifications" }, { href: "/admin/help", label: "Help" }, { href: "/admin/account", label: "Account" }] },
  ] : [
    { label: "Families", items: [
      { href: "/admin", label: "Today", exact: true },
      { href: "/admin/families", label: "Families" },
      { href: "/admin/messages", label: "Messages" },
      { href: "/admin/forms", label: "Forms & documents" },
      { href: "/admin/feedback", label: "Caregiver feedback" },
      ...(admin ? [{ href: "/admin/inquiries", label: "Inquiries" }] : []),
    ] },
    { label: "Learning content", items: [
      { href: "/admin/library", label: "Learning library" },
      { href: "/admin/resources", label: "Family resources" },
      ...(admin ? [{ href: "/admin/content", label: "Content review" }] : []),
    ] },
    ...(admin ? [{ label: "Business", items: [
      { href: "/admin/operations", label: "Operations" },
      ...(owner ? [{ href: "/admin/team", label: "Team access" }] : []),
    ] }] : []),
    ...(admin || technical ? [{ label: "Technical", items: [{ href: "/admin/technical", label: "Health and support" }] }] : []),
    { label: "You", items: [
      { href: "/admin/notifications", label: "Notifications" },
      { href: "/admin/help", label: "Help and tour" },
      { href: "/admin/account", label: "Account" },
    ] },
  ];
  return (
    <nav className="ve-admin-nav" aria-label="Admin">
      {groups.map((g) => (
        <div key={g.label} className="ve-admin-nav-group">
          <p className="ve-admin-nav-label" aria-hidden="true">{g.label}</p>
          <ul aria-label={g.label}>
            {g.items.map((i) => (
              <li key={i.href}>
                <Link href={i.href} aria-current={isOn(path, i.href, i.exact) ? "page" : undefined}>
                  {i.label}
                  {i.href === "/admin/messages" && <Unread n={unread} />}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ))}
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
  // Mockup: Home, My Plan, Around the Table and More; Messages and Forms stay one tap away.
  const items = [
    { href: childId ? base : "/portal", label: "Today", exact: true, d: "M4 11l8-7 8 7v9a1 1 0 0 1-1 1h-5v-6h-4v6H5a1 1 0 0 1-1-1z" },
    { href: childId ? `${base}/check-in` : "/portal", label: "Check-in", d: "M9 11l2 2 4-4M5 4h14v16H5z" },
    { href: "/portal/table", label: "Table", d: "M3 10h18M5 10v9M19 10v9M8 6c0-1.5 1.8-2 4-2s4 .5 4 2" },
    { href: "/portal/messages", label: "Messages", d: "M5 4h14v12H9l-4 4zM9 9h6M9 12h4" },
    { href: "/portal/forms", label: "Forms", d: "M7 3h7l5 5v13H7zM14 3v5h5M10 13h6M10 17h6" },
    { href: "/portal/more", label: "More", d: "M5 12h.01M12 12h.01M19 12h.01" },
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
