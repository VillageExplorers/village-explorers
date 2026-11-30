import Link from "next/link";
import { notFound } from "next/navigation";
import { ResourceView } from "@/components/app/ResourceView";
import { asSessionUser, requireStaff } from "@/lib/auth/session";
import { asUser } from "@/lib/db/server";
import { getResource, relatedResources } from "@/lib/resources";

export const metadata = { title: "Preview" };

/** How the resource looks to a family, on a phone-width column. */
export default async function ResourcePreview({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const s = await requireStaff();
  const d = await asUser(asSessionUser(s), async (q) => {
    const r = await getResource(q, id);
    return r ? { r, related: await relatedResources(q, r.related) } : null;
  });
  if (!d) notFound();
  return (
    <>
      <p className="ve-breadcrumb"><Link href={`/admin/resources/${id}`}>Back to editing</Link></p>
      <p className="ve-notice" role="note">Preview{d.r.status !== "published" ? ": families can't see this until it's published." : "."}</p>
      <div className="ve-phone-preview"><ResourceView r={d.r} related={d.related} back={`/admin/resources/${id}/preview`} /></div>
    </>
  );
}
