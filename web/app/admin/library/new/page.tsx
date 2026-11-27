import Link from "next/link";
import { Flash } from "@/components/app/Flash";
import { MasterForm } from "@/components/app/MasterForm";
import { requireStaff } from "@/lib/auth/session";

export const metadata = { title: "New activity" };

export default async function NewMaster({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  const sp = await searchParams;
  await requireStaff();
  return (
    <>
      <p className="ve-breadcrumb"><Link href="/admin/library">Learning library</Link></p>
      <div className="ve-page-head"><div><p className="ve-eyebrow">Builder</p><h1>New activity or lesson</h1></div></div>
      <Flash {...sp} />
      <section className="ve-card ve-box" style={{ maxWidth: "48rem" }}>
        <MasterForm />
      </section>
    </>
  );
}
