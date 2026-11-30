import Link from "next/link";
import { Flash } from "@/components/app/Flash";
import { ResourceForm } from "@/components/app/ResourceForm";
import { requireStaff } from "@/lib/auth/session";
import { COLLECTIONS, type Collection } from "@/lib/resources";

export const metadata = { title: "New family resource" };

export default async function NewResource({ searchParams }: { searchParams: Promise<{ collection?: string; ok?: string; error?: string }> }) {
  const sp = await searchParams;
  await requireStaff();
  const c = (sp.collection && sp.collection in COLLECTIONS ? sp.collection : "around_the_table") as Collection;
  return (
    <>
      <p className="ve-breadcrumb"><Link href={`/admin/resources?collection=${c}`}>{COLLECTIONS[c].title}</Link></p>
      <div className="ve-page-head"><div><p className="ve-eyebrow">New</p><h1>{COLLECTIONS[c].title}</h1></div></div>
      <Flash ok={sp.ok} error={sp.error} />
      <section className="ve-card ve-box" style={{ maxWidth: "48rem" }}><ResourceForm collection={c} /></section>
    </>
  );
}
