import Link from "next/link";
import { notFound } from "next/navigation";
import { LessonView } from "@/components/app/LessonView";
import { asSessionUser, requireStaff } from "@/lib/auth/session";
import { asUser } from "@/lib/db/server";
import { mergeLesson, type LessonBody } from "@/lib/lesson";

export const metadata = { title: "Preview" };

export default async function MasterPreview({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ v?: string }> }) {
  const { id } = await params;
  const { v } = await searchParams;
  const s = await requireStaff();
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const d = await asUser(asSessionUser(s), async (q) => {
    const m = (await q.query<{ title: string; kind: string; theme: string | null; minutes: number | null; age_min: number; age_max: number; body: LessonBody }>(
      "select title, kind::text, theme, minutes, age_min, age_max, body from master_resources where id = $1", [id])).rows[0];
    if (!m) return null;
    const versions = (await q.query<{ id: string; label: string; changes: LessonBody }>(
      "select id, label, changes from resource_adaptations where master_id = $1 and child_id is null order by label", [id])).rows;
    return { m, versions };
  });
  if (!d) notFound();
  const chosen = d.versions.find((x) => x.id === v) ?? null;
  return (
    <>
      <p className="ve-breadcrumb"><Link href={`/admin/library/${id}`}>Back to the builder</Link></p>
      <p className="ve-notice" role="note">Preview: how families will see this {chosen ? `version (${chosen.label})` : "main version"}.</p>
      <nav aria-label="Versions" className="ve-child-switch" style={{ marginTop: "1rem" }}>
        <Link href={`/admin/library/${id}/preview`} aria-current={!chosen ? "page" : undefined}>Main version</Link>
        {d.versions.map((x) => <Link key={x.id} href={`/admin/library/${id}/preview?v=${x.id}`} aria-current={chosen?.id === x.id ? "page" : undefined}>{x.label}</Link>)}
      </nav>
      <article className="ve-card ve-box" style={{ maxWidth: "48rem" }}>
        <LessonView lesson={mergeLesson(d.m, chosen)} />
      </article>
    </>
  );
}
