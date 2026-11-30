import Link from "next/link";
import { Flash } from "@/components/app/Flash";
import { asSessionUser, requireFamilySession } from "@/lib/auth/session";
import { asUser } from "@/lib/db/server";
import { AUDIENCE } from "@/lib/comms";
import { startThreadAction } from "@/app/portal/actions";

export const metadata = { title: "New message" };

type Target = { value: string; label: string; guardian: boolean };

export default async function NewMessage({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string; child?: string }> }) {
  const sp = await searchParams;
  const s = await requireFamilySession();
  const targets = await asUser(asSessionUser(s), async (q) => {
    const kids = (await q.query<{ id: string; first_name: string; guardian: boolean }>(
      `select c.id, c.first_name, is_child_guardian(c.id) guardian from children c
       where is_child_guardian(c.id) or child_perm(c.id, 'message_team') order by c.first_name`)).rows;
    const fams = (await q.query<{ id: string; name: string }>(
      "select f.id, f.name from families f where is_guardian(f.id) order by f.name")).rows;
    return [
      ...kids.map((k): Target => ({ value: `child:${k.id}`, label: `About ${k.first_name}`, guardian: k.guardian })),
      ...fams.map((f): Target => ({ value: `family:${f.id}`, label: `The whole ${f.name.replace(/ family$/i, "")} family`, guardian: true })),
    ];
  });

  return (
    <div className="ve-stack" style={{ maxWidth: "40rem" }}>
      <p className="ve-breadcrumb"><Link href="/portal/messages">Messages</Link></p>
      <div className="ve-page-head"><div><p className="ve-eyebrow">New message</p><h1>Write to the team</h1></div></div>
      <Flash ok={sp.ok} error={sp.error} />
      {targets.length === 0 ? (
        <p className="ve-empty">Messaging hasn&apos;t been switched on for you. The family can turn it on from their account.</p>
      ) : (
        <form action={startThreadAction} className="ve-card ve-box ve-form">
          <div className="ve-field">
            <label className="ve-label" htmlFor="target">What is it about?</label>
            <select id="target" name="target" className="ve-input" defaultValue={sp.child ? `child:${sp.child}` : targets[0].value}>
              {targets.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
            </select>
          </div>
          <fieldset className="ve-chips">
            <legend className="ve-label">Who can read it</legend>
            {Object.entries(AUDIENCE).map(([k, a]) => (
              <label key={k} className="ve-chip"><input type="radio" name="audience" value={k} defaultChecked={k === "circle"} /><span>{a.label}</span></label>
            ))}
            <ul className="ve-hint" style={{ width: "100%", margin: 0, paddingLeft: "1.1rem" }}>
              {Object.values(AUDIENCE).map((a) => <li key={a.label}><strong>{a.label}:</strong> {a.help}</li>)}
              <li>Messages about the whole family go to the guardians and the team, unless you choose owners and admins only.</li>
            </ul>
            <p className="ve-hint" style={{ width: "100%" }}>You&apos;ll see the full list of people on the conversation once it&apos;s sent.</p>
          </fieldset>
          <div className="ve-field">
            <label className="ve-label" htmlFor="subject">Subject</label>
            <input id="subject" name="subject" className="ve-input" required minLength={2} maxLength={120} />
          </div>
          <div className="ve-field">
            <label className="ve-label" htmlFor="body">Message</label>
            <textarea id="body" name="body" className="ve-textarea" required maxLength={5000} rows={6} />
            <p className="ve-hint">Development build: use made-up details only.</p>
          </div>
          <div className="ve-actions"><button className="ve-btn" type="submit">Send message</button></div>
        </form>
      )}
    </div>
  );
}
