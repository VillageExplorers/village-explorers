import Link from "next/link";
import { notFound } from "next/navigation";
import { Flash } from "@/components/app/Flash";
import { PrintButton } from "@/components/app/PrintButton";
import { ResourceView } from "@/components/app/ResourceView";
import { asSessionUser, requireFamilySession } from "@/lib/auth/session";
import { asUser } from "@/lib/db/server";
import { COLLECTIONS, getResource, relatedResources } from "@/lib/resources";

export const metadata = { title: "Resource" };

export default async function ResourceItem({ params, searchParams }: {
  params: Promise<{ id: string }>; searchParams: Promise<{ ok?: string; error?: string }>;
}) {
  const { id } = await params;
  const sp = await searchParams;
  const s = await requireFamilySession();
  const d = await asUser(asSessionUser(s), async (q) => {
    const r = await getResource(q, id);
    if (!r || r.status !== "published") return null;
    return { r, related: await relatedResources(q, r.related) };
  });
  if (!d) notFound();
  const { r } = d;
  const col = r.collection ? COLLECTIONS[r.collection] : null;
  return (
    <div className="ve-stack" style={{ maxWidth: "46rem" }}>
      <div className="ve-row ve-no-print" style={{ justifyContent: "space-between" }}>
        <p className="ve-breadcrumb">{col ? <Link href={`/portal/resources/${col.slug}`}>{col.title}</Link> : <Link href="/portal/more">More</Link>}</p>
        {(r.kind === "recipe" || r.collection === "coloring") && <PrintButton label={r.kind === "recipe" ? "Print recipe" : "Print sheet"} />}
      </div>
      <Flash ok={sp.ok} error={sp.error} />
      <ResourceView r={r} related={d.related} back={`/portal/resources/item/${r.id}`} family />
    </div>
  );
}
