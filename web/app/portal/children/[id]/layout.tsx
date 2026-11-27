import Link from "next/link";
import { notFound } from "next/navigation";
import { asSessionUser, requireFamilySession } from "@/lib/auth/session";
import { asUser } from "@/lib/db/server";
import { myChildren } from "@/lib/family";

/* A child's area. If row-level security doesn't return this child for this
   adult, the page doesn't exist for them: no hint that it does elsewhere. */
export default async function ChildLayout({ children, params }: { children: React.ReactNode; params: Promise<{ id: string }> }) {
  const { id } = await params;
  const s = await requireFamilySession();
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const kids = await asUser(asSessionUser(s), (q) => myChildren(q, s.userId));
  if (!kids.some((k) => k.id === id)) notFound();
  return (
    <>
      {kids.length > 1 && (
        <nav aria-label="Choose a child" className="ve-child-switch">
          {kids.map((k) => (
            <Link key={k.id} href={`/portal/children/${k.id}`} aria-current={k.id === id ? "page" : undefined}>
              <span className="ve-avatar" aria-hidden="true">{k.first_name[0]}</span>{k.first_name}
            </Link>
          ))}
        </nav>
      )}
      {children}
    </>
  );
}
