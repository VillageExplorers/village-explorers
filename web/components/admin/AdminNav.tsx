"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { DeptIcon } from "@/components/admin/DeptIcon";
import { departmentOf, departmentsFor, isPage, type Viewer } from "@/lib/admin/departments";

const Unread = ({ n }: { n: number }) =>
  n > 0 ? <span className="ve-badge" data-testid="nav-unread"><span aria-hidden="true">{n > 99 ? "99+" : n}</span><span className="ve-sr-only">{`, ${n} unread`}</span></span> : null;

/*
  The side menu: one entry per department. On a wide screen it is always
  open; on a phone or tablet it is a Menu button. Pages inside a department
  are in the bar at the top of the page (DeptBar).
*/
export function AdminNav({ viewer, unread = 0 }: { viewer: Viewer; unread?: number }) {
  const path = usePathname();
  const list = departmentsFor(viewer);
  const here = departmentOf(path, list);
  const menu = useRef<HTMLDetailsElement>(null);

  // Choosing a department, pressing Escape or tapping elsewhere closes the phone menu.
  useEffect(() => { if (menu.current) menu.current.open = false; }, [path]);
  useEffect(() => {
    const close = (e: Event) => {
      const el = menu.current;
      if (!el?.open) return;
      if (e instanceof KeyboardEvent) {
        if (e.key !== "Escape") return;
        el.querySelector("summary")?.focus();
      } else if (el.contains(e.target as Node)) return;
      el.open = false;
    };
    document.addEventListener("keydown", close);
    document.addEventListener("pointerdown", close);
    return () => { document.removeEventListener("keydown", close); document.removeEventListener("pointerdown", close); };
  }, []);

  const items = (
    <ul aria-label="Departments">
      {list.map((d) => (
        <li key={d.key}>
          <Link href={d.pages[0].href} data-dept={d.key}
            aria-current={here?.key === d.key ? (path === d.pages[0].href ? "page" : "true") : undefined}>
            <DeptIcon dept={d.key} />
            <span>{d.label}</span>
            {d.pages.some((p) => p.unread) && <Unread n={unread} />}
          </Link>
        </li>
      ))}
    </ul>
  );
  return (
    <>
      <nav className="ve-admin-nav" aria-label="Departments">{items}</nav>
      <details className="ve-admin-menu" ref={menu}>
        <summary>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16" /></svg>
          Menu
        </summary>
        <nav aria-label="Departments menu">{items}</nav>
      </details>
    </>
  );
}

/** The bar above every page: which department this is, and its other pages. */
export function DeptBar({ viewer, unread = 0 }: { viewer: Viewer; unread?: number }) {
  const path = usePathname();
  const list = departmentsFor(viewer);
  const d = departmentOf(path, list);
  if (!d) return null;
  return (
    <div className="ve-deptbar" data-dept={d.key}>
      <p className="ve-deptbar-name"><DeptIcon dept={d.key} size={36} /><span>{d.label}</span></p>
      {d.pages.length > 1 && (
        <nav aria-label={`${d.label} pages`}>
          <ul>
            {d.pages.map((p) => (
              <li key={p.href}>
                <Link href={p.href} aria-current={isPage(path, p) ? (path === p.href ? "page" : "true") : undefined}>
                  {p.label}{p.unread && unread > 0 && <span className="ve-badge"><span aria-hidden="true">{unread > 99 ? "99+" : unread}</span><span className="ve-sr-only">{`, ${unread} unread`}</span></span>}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      )}
    </div>
  );
}
