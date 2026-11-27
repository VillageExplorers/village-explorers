import { asSessionUser, requireFamilySession } from "@/lib/auth/session";
import { asUser } from "@/lib/db/server";
import { ageFrom } from "@/lib/lesson";

export const metadata = { title: "My Explorer" };

/* My Explorer: a living picture of the child, written with the family. */
export default async function Explorer({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const s = await requireFamilySession();
  const d = await asUser(asSessionUser(s), async (q) => {
    const child = (await q.query<{ first_name: string; birth_month: string | null }>("select first_name, birth_month::text from children where id = $1", [id])).rows[0];
    const profile = (await q.query<{ interests: string[]; goals: string[]; preferences: string[]; routines: { note?: string } }>(
      "select interests, goals, preferences, routines from learning_profiles where child_id = $1", [id])).rows[0];
    const support = (await q.query<{ needs: string[]; communication: string | null; caregiver_guidance: string | null }>(
      "select needs, communication, caregiver_guidance from child_support_needs where child_id = $1", [id])).rows[0];
    const guidance = support ? null : (await q.query<{ g: string | null }>("select caregiver_guidance($1) g", [id])).rows[0]?.g ?? null;
    return { child, profile, support, guidance };
  });
  const age = ageFrom(d.child.birth_month);
  const Chips = ({ items }: { items: string[] }) =>
    items.length ? <p style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>{items.map((x) => <span key={x} className="ve-badge">{x}</span>)}</p> : <p className="ve-meta">Nothing added yet.</p>;

  return (
    <div className="ve-stack" style={{ maxWidth: "48rem" }}>
      <div className="ve-page-head" style={{ justifyContent: "flex-start" }}>
        <span className="ve-avatar ve-avatar--lg" aria-hidden="true">{d.child.first_name[0]}</span>
        <div>
          <p className="ve-eyebrow">My Explorer</p>
          <h1>{d.child.first_name}{age !== null ? `, ${age}` : ""}</h1>
        </div>
      </div>
      {!d.profile ? (
        <p className="ve-empty">The learning profile is shared with people who can see {d.child.first_name}&apos;s plans.</p>
      ) : (
        <div className="ve-grid">
          <section className="ve-card ve-box"><h2>Loves</h2><Chips items={d.profile.interests} /></section>
          <section className="ve-card ve-box"><h2>Working toward</h2><Chips items={d.profile.goals} /></section>
          <section className="ve-card ve-box"><h2>Learns best</h2><Chips items={d.profile.preferences} /></section>
          {d.profile.routines?.note && <section className="ve-card ve-box"><h2>Rhythm of the day</h2><p>{d.profile.routines.note}</p></section>}
        </div>
      )}
      {d.support ? (
        <section className="ve-card ve-box" aria-labelledby="sup-h">
          <h2 id="sup-h">Support</h2>
          <p className="ve-meta">Visible to {d.child.first_name}&apos;s guardians and caregivers they&apos;ve chosen.</p>
          <Chips items={d.support.needs} />
          {d.support.communication && <p><strong>Communication: </strong>{d.support.communication}</p>}
          {d.support.caregiver_guidance && <div className="ve-tip"><strong>Good to know: </strong>{d.support.caregiver_guidance}</div>}
        </section>
      ) : d.guidance ? (
        <div className="ve-tip"><strong>Good to know: </strong>{d.guidance}</div>
      ) : null}
    </div>
  );
}
