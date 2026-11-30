import { Flash } from "@/components/app/Flash";
import { asSessionUser, requireFamilySession } from "@/lib/auth/session";
import { asUser } from "@/lib/db/server";
import { childPerms } from "@/lib/family";
import { shortDate } from "@/lib/lesson";
import { addHighlightAction, removeHighlightAction } from "@/app/portal/resource-actions";

export const metadata = { title: "Highlights" };

type H = { id: string; kind: string; body: string; audience: string; author: string; mine: boolean; created_at: string;
  doc: string | null; activity: string | null; in_checkin: boolean };
const KIND: Record<string, string> = { photo: "Photo", win: "Small win", quote: "Funny quote" };

/* My Child's Highlights (mockup): a photo, a small win or a funny quote,
   shared with "Bianca only" or "Bianca and approved caregivers". */
export default async function Highlights({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ ok?: string; error?: string }> }) {
  const { id } = await params;
  const sp = await searchParams;
  const s = await requireFamilySession();
  const d = await asUser(asSessionUser(s), async (q) => {
    const child = (await q.query<{ first_name: string }>("select first_name from children where id = $1", [id])).rows[0];
    const perms = await childPerms(q, id);
    const consent = (await q.query<{ ok: boolean }>("select consent_granted(child_family($1), $1, 'photo_storage') ok", [id])).rows[0]?.ok ?? false;
    const items = (await q.query<H>(
      `select h.id, h.kind, h.body, h.audience, coalesce(p.display_name, 'Someone') author, h.author_id = auth.uid() mine, h.created_at::text,
              (select d.id from documents d where d.highlight_id = h.id limit 1) doc,
              (select m.title from plan_items i join master_resources m on m.id = i.master_id where i.id = h.plan_item_id) activity,
              h.checkin_id is not null in_checkin
       from highlights h left join profiles p on p.id = h.author_id where h.child_id = $1 order by h.created_at desc limit 60`, [id])).rows;
    const activities = (await q.query<{ id: string; title: string }>(
      `select i.id, m.title from plan_items i join weekly_plans p on p.id = i.plan_id join master_resources m on m.id = i.master_id
       where p.child_id = $1 and p.status = 'published' order by p.week_start desc, i.position limit 20`, [id])).rows;
    return { child, perms, consent, items, activities };
  });
  const canAdd = d.perms.guardian || d.perms.log;
  const canPhoto = d.perms.upload_photos && d.consent;

  return (
    <div className="ve-stack" style={{ maxWidth: "48rem" }}>
      <div className="ve-page-head"><div><p className="ve-eyebrow">{d.child.first_name}</p><h1>Highlights</h1>
        <p className="ve-muted">Save a small win, a funny quote or a photo. You can bring any of yours into a weekly check-in.</p></div></div>
      <Flash ok={sp.ok} error={sp.error} />

      {canAdd && (
        <form action={addHighlightAction} className="ve-card ve-box ve-stack-sm" encType="multipart/form-data">
          <h2>Add a highlight</h2>
          <input type="hidden" name="child_id" value={id} />
          <fieldset className="ve-chips">
            <legend className="ve-label">What is it?</legend>
            <label className="ve-chip"><input type="radio" name="kind" value="win" defaultChecked /><span>Small win</span></label>
            <label className="ve-chip"><input type="radio" name="kind" value="quote" /><span>Funny quote</span></label>
            {canPhoto && <label className="ve-chip"><input type="radio" name="kind" value="photo" /><span>Photo</span></label>}
          </fieldset>
          <div className="ve-field"><label className="ve-label" htmlFor="hl-body">What happened, or what they said (a caption for a photo)</label>
            <textarea id="hl-body" name="body" className="ve-textarea" maxLength={1000} /></div>
          {canPhoto && <div className="ve-field"><label className="ve-label" htmlFor="hl-photo">Photo (for a photo highlight)</label>
            <input id="hl-photo" name="photo" type="file" accept="image/jpeg,image/png,image/webp" className="ve-input" /></div>}
          {d.activities.length > 0 && <div className="ve-field"><label className="ve-label" htmlFor="hl-item">Link to an activity (optional)</label>
            <select id="hl-item" name="plan_item_id" className="ve-select" defaultValue="">
              <option value="">None</option>
              {d.activities.map((a) => <option key={a.id} value={a.id}>{a.title}</option>)}
            </select></div>}
          <fieldset className="ve-stack-sm">
            <legend className="ve-label">Who can see it?</legend>
            <label className="ve-check"><input type="radio" name="audience" value="team" defaultChecked /> Bianca and Alex only</label>
            <label className="ve-check"><input type="radio" name="audience" value="circle" /> Bianca, Alex and {d.child.first_name}&apos;s approved caregivers and family</label>
          </fieldset>
          <div className="ve-actions"><button className="ve-btn" type="submit">Save highlight</button></div>
        </form>
      )}

      {d.items.length === 0 ? <p className="ve-empty">No highlights yet.</p> : (
        <ul className="ve-highlights" data-testid="highlights">
          {d.items.map((h) => (
            <li key={h.id} className="ve-card ve-box">
              {h.doc && <img src={`/api/files/${h.doc}`} alt={h.body || "Photo"} loading="lazy" />}
              {h.body && <p className={h.kind === "quote" ? "quote" : ""}>{h.kind === "quote" ? `“${h.body}”` : h.body}</p>}
              <p className="ve-meta">{KIND[h.kind]} · {h.author}{h.mine ? " (you)" : ""} · {shortDate(h.created_at)}
                {h.activity ? ` · ${h.activity}` : ""} · {h.audience === "team" ? "Bianca and Alex only" : "Shared with the circle"}{h.in_checkin ? " · in a check-in" : ""}</p>
              {h.mine && (
                <form action={removeHighlightAction}>
                  <input type="hidden" name="child_id" value={id} /><input type="hidden" name="id" value={h.id} />
                  <button type="submit" className="ve-linkbtn">Remove</button>
                </form>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
