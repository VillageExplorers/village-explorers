import { Flash } from "@/components/app/Flash";
import { asSessionUser, requireOwner } from "@/lib/auth/session";
import { asUser } from "@/lib/db/server";
import { addTeammateAction, changeAccessAction, resetMfaAction, setActiveAction } from "./actions";

export const metadata = { title: "Team access" };

type Access = "owner" | "admin" | "educator" | "technical";
type Mate = {
  user_id: string; display_name: string; email: string; access: Access; active: boolean; mfa: boolean;
  claim_by: string | null; last_seen: string | null; families: number;
};

const ACCESS: Record<Access, { label: string; what: string }> = {
  owner: { label: "Owner", what: "Everything an admin can do, plus this page: who is on the team and what they can do." },
  admin: { label: "Admin", what: "Families, enrollment, content, memberships and operations. Can't change team access." },
  educator: { label: "Educator", what: "Lesson plans and messages for the families they're assigned to, and the learning library." },
  technical: { label: "Technical administrator", what: "Platform health, launch readiness and technical help requests. No family records or business figures." },
};
const day = (d: string) => new Date(d).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });

function AccessSelect({ id, value }: { id: string; value?: Access }) {
  return (
    <select id={id} name="access" className="ve-input" defaultValue={value ?? "educator"}>
      {(Object.keys(ACCESS) as Access[]).map((a) => <option key={a} value={a}>{ACCESS[a].label}</option>)}
    </select>
  );
}

function status(m: Mate) {
  if (!m.active) return { tag: "ve-tag ve-tag--clay", text: "No access" };
  if (!m.mfa) return { tag: "ve-tag ve-tag--draft", text: m.claim_by ? `Not set up yet (until ${day(m.claim_by)})` : "Two-step not set up yet" };
  return { tag: "ve-tag", text: "Two-step on" };
}

/* Owners only: Bianca and Alex decide who is on the team. */
export default async function Team({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  const sp = await searchParams;
  const s = await requireOwner();
  const team = await asUser(asSessionUser(s), async (q) =>
    (await q.query<Mate>("select user_id, display_name, email, access, active, mfa, claim_by::text, last_seen::text, families from team_overview()")).rows);
  return (
    <>
      <div className="ve-page-head">
        <div>
          <p className="ve-eyebrow">Owners only</p>
          <h1>Team access</h1>
          <p className="ve-muted">Everyone has their own account, and everyone uses two-step sign-in. Changes are recorded in the history.</p>
        </div>
      </div>
      <Flash ok={sp.ok} error={sp.error} />
      <div className="ve-grid">
        <section className="ve-card ve-box" aria-labelledby="team-h">
          <h2 id="team-h">Your team</h2>
          <ul className="ve-list" data-testid="team-list">
            {team.map((m) => {
              const st = status(m);
              const me = m.user_id === s.userId;
              return (
                <li key={m.user_id} data-email={m.email} className="ve-stack-sm">
                  <div className="ve-row">
                    <p><strong>{m.display_name}</strong>{me ? " (you)" : ""}<br /><span className="ve-meta">{m.email}</span></p>
                    <p>{ACCESS[m.access].label} <span className={st.tag}>{st.text}</span></p>
                  </div>
                  <p className="ve-meta">
                    {m.last_seen ? `Last in the admin portal ${day(m.last_seen)}` : "Hasn't opened the admin portal yet"}
                    {m.families ? ` · ${m.families} ${m.families === 1 ? "family" : "families"} assigned` : ""}
                  </p>
                  {me ? <p className="ve-meta">You can&apos;t change your own access. The other owner can.</p> : (
                    <details>
                      <summary>Change access<span className="ve-sr-only"> for {m.display_name}</span></summary>
                      <div className="ve-stack-sm">
                        {m.active ? (
                          <>
                            <form action={changeAccessAction} className="ve-form" data-form="access">
                              <input type="hidden" name="user_id" value={m.user_id} />
                              <div className="ve-field">
                                <label className="ve-label" htmlFor={`a-${m.user_id}`}>Access</label>
                                <AccessSelect id={`a-${m.user_id}`} value={m.access} />
                              </div>
                              <div className="ve-actions"><button className="ve-btn ve-btn--small" type="submit">Save access</button></div>
                            </form>
                            <form action={resetMfaAction} className="ve-form" data-form="mfa">
                              <input type="hidden" name="user_id" value={m.user_id} />
                              <label className="ve-check"><input type="checkbox" name="confirm" /> They lost their phone and their recovery codes, and I checked with them directly.</label>
                              <div className="ve-actions"><button className="ve-btn ve-btn--small ve-btn--secondary" type="submit">Reset two-step sign-in</button></div>
                            </form>
                            <form action={setActiveAction} className="ve-form" data-form="remove">
                              <input type="hidden" name="user_id" value={m.user_id} />
                              <input type="hidden" name="active" value="0" />
                              <label className="ve-check"><input type="checkbox" name="confirm" /> End their access now, including any families they&apos;re assigned to.</label>
                              <div className="ve-actions"><button className="ve-btn ve-btn--small ve-btn--secondary" type="submit">Remove access</button></div>
                            </form>
                          </>
                        ) : (
                          <form action={setActiveAction} data-form="restore">
                            <input type="hidden" name="user_id" value={m.user_id} />
                            <input type="hidden" name="active" value="1" />
                            <button className="ve-btn ve-btn--small" type="submit">Restore access</button>
                          </form>
                        )}
                      </div>
                    </details>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
        <section className="ve-card ve-box" aria-labelledby="add-h">
          <h2 id="add-h">Add someone</h2>
          <form action={addTeammateAction} className="ve-form" id="add-teammate">
            <div className="ve-field">
              <label className="ve-label" htmlFor="t-name">Name</label>
              <input id="t-name" name="name" className="ve-input" required minLength={2} maxLength={80} autoComplete="off" />
            </div>
            <div className="ve-field">
              <label className="ve-label" htmlFor="t-email">Their own email address</label>
              <p className="ve-hint" id="t-email-hint">Never a shared inbox. Check the spelling: this address is how they sign in.</p>
              <input id="t-email" name="email" type="email" className="ve-input" required autoComplete="off" aria-describedby="t-email-hint" />
            </div>
            <div className="ve-field">
              <label className="ve-label" htmlFor="t-access">Access</label>
              <AccessSelect id="t-access" />
            </div>
            <div className="ve-actions"><button className="ve-btn" type="submit">Add to the team</button></div>
          </form>
        </section>
        <section className="ve-card ve-box" aria-labelledby="what-h">
          <h2 id="what-h">What each kind of access means</h2>
          <dl className="ve-dl">
            {(Object.keys(ACCESS) as Access[]).map((a) => <div key={a} style={{ display: "contents" }}><dt>{ACCESS[a].label}</dt><dd>{ACCESS[a].what}</dd></div>)}
          </dl>
          <p className="ve-meta">No kind of access opens a family&apos;s records by itself. That needs an assignment to the family, with a recorded reason.</p>
        </section>
      </div>
    </>
  );
}
