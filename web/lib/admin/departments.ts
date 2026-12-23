/*
  The admin portal's map: ten departments, named for the work rather than the
  software. The side menu, the department bar, the dashboard and the Help page
  all read this one list, so adding a page here is enough to place it.

  This only decides what is offered. Every page checks access again, and the
  database checks it once more.
*/
export type DeptKey =
  | "dashboard" | "families" | "learning" | "communication" | "forms"
  | "resources" | "memberships" | "operations" | "website" | "settings";

/** What the signed-in team member may be offered. */
export type Viewer = { admin: boolean; owner: boolean; technical: boolean };

type Who = "team" | "admins" | "owners" | "technical" | "everyone";
export type DeptPage = {
  href: string; label: string; who: Who;
  /** Only this exact path is the page (its children belong elsewhere). */
  exact?: boolean;
  /** Other paths that belong to this page, such as one child's record under Families. */
  also?: string[];
  unread?: boolean;
};
export type Department = { key: DeptKey; label: string; short: string; about: string; pages: DeptPage[] };

export const DEPARTMENTS: Department[] = [
  { key: "dashboard", label: "Dashboard", short: "Dashboard", about: "What needs you today, and this week at a glance.", pages: [
    { href: "/admin", label: "Today", who: "everyone", exact: true },
    { href: "/admin/notifications", label: "Notifications", who: "everyone" },
    { href: "/admin/help", label: "Help and tour", who: "everyone" },
  ] },
  { key: "families", label: "Families & Enrollment", short: "Families", about: "New inquiries, enrollment, and each family's children, caregivers and permissions.", pages: [
    { href: "/admin/families", label: "Families", who: "team", also: ["/admin/children"] },
    { href: "/admin/inquiries", label: "Enrollment", who: "admins" },
  ] },
  { key: "learning", label: "Learning Studio", short: "Learning", about: "Plan each child's week, and write the activities it is made of.", pages: [
    { href: "/admin/plans", label: "Weekly planner", who: "team" },
    { href: "/admin/library", label: "Learning library", who: "team" },
  ] },
  { key: "communication", label: "Communication", short: "Communication", about: "Conversations with families, and what caregivers noticed this week.", pages: [
    { href: "/admin/messages", label: "Messages", who: "team", unread: true },
    { href: "/admin/feedback", label: "Caregiver feedback", who: "team" },
  ] },
  { key: "forms", label: "Forms & Documents", short: "Forms", about: "Build a form, send it, review the answers, and find any family document.", pages: [
    { href: "/admin/forms", label: "Forms", who: "team" },
    { href: "/admin/documents", label: "Documents", who: "team" },
  ] },
  { key: "resources", label: "Resource Library", short: "Resources", about: "Publish cards, printables, recipes and videos for every family.", pages: [
    { href: "/admin/resources", label: "Family resources", who: "team" },
    { href: "/admin/content", label: "Content review", who: "admins" },
  ] },
  { key: "memberships", label: "Memberships & Billing", short: "Memberships", about: "Who is on which plan, renewals, and payments in test mode.", pages: [
    { href: "/admin/memberships", label: "Memberships", who: "admins", exact: true },
    { href: "/admin/memberships/plans", label: "Plans and prices", who: "admins" },
  ] },
  { key: "operations", label: "Business Operations", short: "Operations", about: "Enrollment, workload, the team, running costs and a record of changes.", pages: [
    { href: "/admin/operations", label: "Overview", who: "admins", exact: true },
    { href: "/admin/operations/activity", label: "Activity history", who: "admins" },
  ] },
  { key: "website", label: "Website Management", short: "Website", about: "Update the public website: words, photos, announcements and questions.", pages: [
    { href: "/admin/website", label: "Website", who: "admins" },
  ] },
  { key: "settings", label: "Settings & Permissions", short: "Settings", about: "Who is on the team, what they can do, your account, and platform health.", pages: [
    { href: "/admin/team", label: "Team access", who: "owners" },
    { href: "/admin/account", label: "Your account", who: "everyone" },
    { href: "/admin/technical", label: "Health and support", who: "technical" },
  ] },
];

/** Technical-only staff keep the platform running; they are never offered family or business pages. */
const techOnly = (v: Viewer) => v.technical && !v.admin;

const offered = (p: DeptPage, v: Viewer) => {
  switch (p.who) {
    case "everyone": return true;
    case "technical": return v.technical || v.admin;
    case "owners": return v.owner;
    case "admins": return v.admin;
    case "team": return !techOnly(v);
  }
};

/** The departments this person works in, each with only the pages they can open. */
export function departmentsFor(v: Viewer): Department[] {
  return DEPARTMENTS.map((d) => ({ ...d, pages: d.pages.filter((p) => offered(p, v)) })).filter((d) => d.pages.length > 0);
}

const under = (path: string, base: string) => path === base || path.startsWith(`${base}/`);
export const isPage = (path: string, p: DeptPage) =>
  (p.exact ? path === p.href : under(path, p.href)) || (p.also?.some((a) => under(path, a)) ?? false);

/** The department a path belongs to. */
export function departmentOf(path: string, list: Department[] = DEPARTMENTS): Department | null {
  return list.find((d) => d.pages.some((p) => isPage(path, p))) ?? null;
}

export const department = (key: DeptKey) => DEPARTMENTS.find((d) => d.key === key)!;
