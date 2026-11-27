import Link from "next/link";
import { notFound } from "next/navigation";
import { Flash } from "@/components/app/Flash";
import { FormBuilder } from "@/components/app/FormBuilder";
import { requireStaff } from "@/lib/auth/session";
import { saveFormTemplateAction } from "../../../comms-actions";

export const metadata = { title: "New form" };

export default async function NewFormTemplate({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  const sp = await searchParams;
  const s = await requireStaff();
  if (s.staffRole === "educator") notFound();
  return (
    <>
      <p className="ve-breadcrumb"><Link href="/admin/forms">Forms</Link></p>
      <div className="ve-page-head"><div><p className="ve-eyebrow">Form library</p><h1>New form</h1>
        <p className="ve-muted">It starts as a draft. Publish it when it&apos;s ready to send.</p></div></div>
      <Flash ok={sp.ok} error={sp.error} />
      <FormBuilder action={saveFormTemplateAction} />
    </>
  );
}
