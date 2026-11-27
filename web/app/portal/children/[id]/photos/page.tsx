import { Flash } from "@/components/app/Flash";
import { asSessionUser, requireFamilySession } from "@/lib/auth/session";
import { asUser } from "@/lib/db/server";
import { childPerms } from "@/lib/family";
import { shortDate } from "@/lib/lesson";
import { uploadPhotoAction } from "@/app/portal/actions";

export const metadata = { title: "Photos" };

/* Photos are private files. Each image loads through /api/files/[id], which
   checks permission and consent, then hands out a link that expires in 60 seconds. */
export default async function Photos({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ ok?: string; error?: string }> }) {
  const { id } = await params;
  const sp = await searchParams;
  const s = await requireFamilySession();
  const d = await asUser(asSessionUser(s), async (q) => {
    const first = (await q.query<{ first_name: string }>("select first_name from children where id = $1", [id])).rows[0].first_name;
    const perms = await childPerms(q, id);
    const photos = (await q.query<{ id: string; filename: string; created_at: string; by: string; shared: boolean }>(
      `select d.id, d.filename, d.created_at::text, p.display_name by, d.share_with_caregivers shared
       from documents d join profiles p on p.id = d.uploaded_by where d.child_id = $1 and d.kind = 'photo' order by d.created_at desc`, [id])).rows;
    return { first, perms, photos };
  });

  return (
    <div className="ve-stack">
      <div className="ve-page-head"><div><p className="ve-eyebrow">Photos</p><h1>{d.first}&apos;s photos</h1>
        <p className="ve-muted">Private to {d.first}&apos;s family, the Village Explorers team, and caregivers the family has allowed.</p></div></div>
      <Flash ok={sp.ok} error={sp.error} />
      {!d.perms.view_photos ? (
        <p className="ve-empty">Photos aren&apos;t shared with you, or the family has paused photo sharing.</p>
      ) : d.photos.length === 0 ? (
        <p className="ve-empty">No photos yet.</p>
      ) : (
        <ul className="ve-photo-grid">
          {d.photos.map((p) => (
            <li key={p.id}>
              <figure style={{ margin: 0 }}>
                <img src={`/api/files/${p.id}`} alt={`Photo shared by ${p.by} on ${shortDate(p.created_at)}`} loading="lazy" />
                <figcaption>{p.by} · {shortDate(p.created_at)}{p.shared ? "" : " · team and family only"}</figcaption>
              </figure>
            </li>
          ))}
        </ul>
      )}
      {d.perms.upload_photos && (
        <form action={uploadPhotoAction} className="ve-card ve-box" style={{ maxWidth: "36rem" }}>
          <h2>Add a photo</h2>
          <p className="ve-notice" role="note">Development build: use fictional test images only, never real photos of children.</p>
          <input type="hidden" name="child_id" value={id} />
          <div className="ve-field"><label className="ve-label" htmlFor="ph">Photo (JPEG, PNG or WebP, up to 5 MB)</label>
            <input id="ph" name="photo" type="file" accept="image/jpeg,image/png,image/webp" className="ve-input" required /></div>
          <fieldset className="ve-chips">
            <legend className="ve-label">Who can see it</legend>
            <label className="ve-chip"><input type="radio" name="share" value="team" defaultChecked /><span>Bianca and Alex only</span></label>
            <label className="ve-chip"><input type="radio" name="share" value="caregivers" /><span>Bianca, Alex and approved caregivers</span></label>
          </fieldset>
          <div className="ve-actions"><button className="ve-btn" type="submit">Upload</button></div>
        </form>
      )}
    </div>
  );
}
