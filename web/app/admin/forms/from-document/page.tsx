import Link from "next/link";
import { notFound } from "next/navigation";
import { FileField } from "@/components/app/FileField";
import { Flash } from "@/components/app/Flash";
import { Submit } from "@/components/app/Submit";
import { requireStaff } from "@/lib/auth/session";
import { formFromUploadAction } from "../../comms-actions";

export const metadata = { title: "Form from a document" };
export const maxDuration = 60; // a long PDF takes a while to read

export default async function FormFromDocument({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  const sp = await searchParams;
  const s = await requireStaff();
  if (s.staffRole !== "owner" && s.staffRole !== "admin") notFound();
  return (
    <>
      <p className="ve-breadcrumb"><Link href="/admin/forms">Forms</Link></p>
      <div className="ve-page-head"><div><p className="ve-eyebrow">Form library</p><h1>Start from a document</h1>
        <p className="ve-muted">Add a plan, worksheet or form. Its blanks, tick boxes and questions become things families can fill in on the website, and its headings and instructions come along.</p></div></div>
      <Flash ok={sp.ok} error={sp.error} />
      <form action={formFromUploadAction} className="ve-card ve-box ve-form ve-uploadbox" data-testid="from-document">
        <FileField name="file" label="Document" kind="fillable" required
          hint="Use a blank copy. Word files come through most accurately. Scans and photos can't be read." />
        <p className="ve-hint">You&apos;ll get a draft to check and correct. Families see nothing until you publish it and send it to them.</p>
        <div className="ve-actions"><Submit className="ve-btn">Make it fillable</Submit></div>
      </form>
    </>
  );
}
