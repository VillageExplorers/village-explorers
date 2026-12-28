import Link from "next/link";
import { Submit } from "@/components/app/Submit";
import { notFound } from "next/navigation";
import { Flash } from "@/components/app/Flash";
import { asSessionUser, requireStaff } from "@/lib/auth/session";
import { asUser } from "@/lib/db/server";
import { ageFrom, PERMISSIONS, shortDate } from "@/lib/lesson";
import {
  addChildAction, addHouseholdAction, inviteAction, revokeCaregiverAction, revokeInvitationAction, updateCaregiverAction,
} from "../../actions";
import { sendFormAction, staffStartThreadAction, staffUploadDocumentAction } from "../../comms-actions";
import { ThreadList } from "@/components/app/Messages";
import { FileField } from "@/components/app/FileField";
import { MakeFillable } from "@/components/app/MakeFillable";
import { canBeFillable } from "@/lib/uploadRules";
import { DOC_KIND, listDocuments, listFormRequests, listThreads, STAFF_FORM_STATUS } from "@/lib/comms";
import {
  approveRecoveryAction, cancelRecoveryAction, logPlanningTimeAction, openRecoveryAction, recordTestBillingAction,
} from "../../resource-actions";
import { dollars, MEMBERSHIP_STATUS, PROVISIONAL_PRICES } from "@/lib/billing";

export const metadata = { title: "Family" };

type Caregiver = { id: string; child_id: string; user_id: string; display_name: string; relationship: string; household: string | null } & Record<string, unknown>;

export default async function FamilyPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ ok?: string; error?: string }> }) {
  const { id } = await params;
  const sp = await searchParams;
  const s = await requireStaff();
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const d = await asUser(asSessionUser(s), async (q) => {
    const ok = (await q.query<{ ok: boolean }>("select staff_family($1) ok", [id])).rows[0].ok;
    if (!ok) return null;
    const fam = (await q.query<{ name: string; plan: string | null; status: string | null }>(
      `select f.name, p.name plan, m.status::text from families f left join family_memberships m on m.family_id = f.id
       left join membership_plans p on p.code = m.plan_code where f.id = $1`, [id])).rows[0];
    const households = (await q.query<{ id: string; name: string }>("select id, name from households where family_id = $1 order by name", [id])).rows;
    const children = (await q.query<{ id: string; first_name: string; birth_month: string | null }>(
      "select id, first_name, birth_month::text from children where family_id = $1 order by created_at", [id])).rows;
    const guardians = (await q.query<{ child_id: string; user_id: string; display_name: string; relationship: string; can_manage_caregivers: boolean; role: string; household: string | null }>(
      `select g.child_id, g.user_id, p.display_name, g.relationship, g.can_manage_caregivers, fm.role::text, h.name household
       from child_guardians g join profiles p on p.id = g.user_id
       join family_members fm on fm.user_id = g.user_id and fm.family_id = $1
       left join households h on h.id = fm.household_id
       where g.status = 'active' and g.child_id in (select id from children where family_id = $1)`, [id])).rows;
    const caregivers = (await q.query<Caregiver>(
      `select cc.*, p.display_name, h.name household from child_caregivers cc join profiles p on p.id = cc.user_id
       left join households h on h.id = cc.household_id
       where cc.status = 'active' and cc.child_id in (select id from children where family_id = $1) order by p.display_name`, [id])).rows;
    const invitations = (await q.query<{ id: string; email: string; kind: string; expires_at: string; children: string | null }>(
      `select i.id, i.email, i.kind, i.expires_at::text,
              (select string_agg(c.first_name, ', ') from invitation_children ic join children c on c.id = ic.child_id where ic.invitation_id = i.id) children
       from invitations i where i.family_id = $1 and i.accepted_at is null and i.revoked_at is null and i.expires_at > now()
       order by i.created_at desc`, [id])).rows;
    const threads = await listThreads(q, s.userId, { familyId: id, limit: 10 });
    const forms = await listFormRequests(q, { familyId: id });
    const docs = await listDocuments(q, { familyId: id });
    const templates = (await q.query<{ id: string; title: string; scope: string }>(
      "select id, title, scope from form_templates where status = 'published' order by title")).rows;
    const members = (await q.query<{ user_id: string; display_name: string; role: string }>(
      `select fm.user_id, p.display_name, fm.role::text from family_members fm join profiles p on p.id = fm.user_id
       where fm.family_id = $1 order by fm.role = 'account_holder' desc, p.display_name`, [id])).rows;
    const membership = (await q.query<{ plan_code: string; status: string; current_period_end: string | null; cancel_at_period_end: boolean; grace_until: string | null; good: boolean }>(
      `select plan_code, status::text, current_period_end::text, cancel_at_period_end, grace_until::text, membership_in_good_standing(family_id) good
       from family_memberships where family_id = $1`, [id])).rows[0] ?? null;
    const billing = (await q.query<{ kind: string; amount_cents: number | null; description: string; occurred_at: string }>(
      "select kind, amount_cents, description, occurred_at::text from billing_events where family_id = $1 order by occurred_at desc limit 10", [id])).rows;
    const recoveries = (await q.query<{ id: string; who: string; new_email: string; verification: string; opened_by: string; opener: string; opened_at: string; mine: boolean }>(
      `select r.id, p.display_name who, r.new_email, r.verification, r.opened_by, o.display_name opener, r.opened_at::text, r.opened_by = auth.uid() mine
       from account_recoveries r join profiles p on p.id = r.user_id join profiles o on o.id = r.opened_by
       where r.family_id = $1 and r.approved_at is null and r.canceled_at is null and r.opened_at > now() - interval '7 days'
       order by r.opened_at desc`, [id])).rows;
    const time = (await q.query<{ minutes: number; note: string; worked_on: string; who: string; child: string | null }>(
      `select t.minutes, t.note, t.worked_on::text, p.display_name who, c.first_name child from planning_time t
       join profiles p on p.id = t.staff_id left join children c on c.id = t.child_id
       where t.family_id = $1 order by t.worked_on desc, t.created_at desc limit 10`, [id])).rows;
    const minutes30 = Number((await q.query<{ n: string }>(
      "select coalesce(sum(minutes), 0) n from planning_time where family_id = $1 and worked_on > current_date - 30", [id])).rows[0].n);
    return { fam, households, children, guardians, caregivers, invitations, threads, forms, docs, templates, members, membership, billing, recoveries, time, minutes30 };
  });
  if (!d) notFound();

  return (
    <>
      <p className="ve-breadcrumb"><Link href="/admin/families">Families</Link></p>
      <div className="ve-page-head">
        <div>
          <h1>{d.fam.name}</h1>
          <p className="ve-muted">{d.fam.plan ? `${d.fam.plan} · ${d.fam.status}` : "No membership"} · Fictional test family</p>
        </div>
      </div>
      <Flash {...sp} />
      <nav className="ve-jump" aria-label="On this page">
        <a href="#kids-h">Children</a><a href="#inv-h">Invite</a><a href="#child-h">Add a child</a><a href="#msg-h">Conversations</a><a href="#forms-h">Forms</a><a href="#docs-h">Documents</a><a href="#membership">Membership</a><a href="#planning-time">Planning time</a>{s.staffRole !== "educator" && <a href="#recovery">Account recovery</a>}
      </nav>

      <div className="ve-stack">
        <section aria-labelledby="kids-h" className="ve-stack-sm">
          <h2 id="kids-h" className="ve-h3" style={{ margin: 0 }}>Children and the adults around them</h2>
          {d.children.length === 0 && <p className="ve-empty">No children yet. Add one below.</p>}
          <div className="ve-grid">
            {d.children.map((c) => {
              const gs = d.guardians.filter((g) => g.child_id === c.id);
              const cs = d.caregivers.filter((g) => g.child_id === c.id);
              return (
                <article key={c.id} className="ve-card ve-box" aria-labelledby={`c-${c.id}`}>
                  <header>
                    <h3 id={`c-${c.id}`} style={{ margin: 0, fontSize: "var(--ve-step-2)" }}>
                      <span className="ve-avatar" aria-hidden="true" style={{ marginRight: 8 }}>{c.first_name[0]}</span>{c.first_name}
                    </h3>
                    <span className="ve-meta">{ageFrom(c.birth_month) !== null ? `Age ${ageFrom(c.birth_month)}` : ""}</span>
                  </header>
                  <p><Link className="ve-btn ve-btn--small" href={`/admin/children/${c.id}`}>Open My Explorer and plans</Link></p>
                  <div className="ve-stack-sm">
                    <h4 className="ve-label" style={{ margin: 0, fontFamily: "var(--ve-font-body)" }}>Parents and guardians</h4>
                    {gs.length === 0 ? <p className="ve-meta">None yet. Invite the account holder below.</p> : (
                      <ul className="ve-list">
                        {gs.map((g, i) => (
                          <li key={i}>
                            <p><strong>{g.display_name}</strong> · {g.relationship}{g.household ? ` · ${g.household}` : ""}</p>
                            <p className="ve-meta">{g.role === "account_holder" ? "Account holder" : "Guardian"}{g.can_manage_caregivers ? " · manages caregivers" : ""}</p>
                          </li>
                        ))}
                      </ul>
                    )}
                    <h4 className="ve-label" style={{ margin: 0, fontFamily: "var(--ve-font-body)" }}>Caregivers</h4>
                    {cs.length === 0 ? <p className="ve-meta">None yet.</p> : (
                      <ul className="ve-list">
                        {cs.map((g) => (
                          <li key={g.id} data-caregiver={g.display_name}>
                            <p><strong>{g.display_name}</strong> · {g.relationship}{g.household ? ` · ${g.household}` : ""}</p>
                            <p className="ve-meta">{PERMISSIONS.filter((p) => g[p.key]).length ? `Can: ${PERMISSIONS.filter((p) => g[p.key]).map((p) => p.label.charAt(0).toLowerCase() + p.label.slice(1)).join("; ")}` : "No permissions switched on"}</p>
                            <details>
                            <summary className="ve-textlink">Change what {g.display_name} can do</summary>
                            <form action={updateCaregiverAction} className="ve-stack-sm">
                              <input type="hidden" name="family_id" value={id} />
                              <input type="hidden" name="link_id" value={g.id} />
                              <fieldset className="ve-toggles">
                                <legend className="ve-sr-only">What {g.display_name} can do for {c.first_name}</legend>
                                {PERMISSIONS.map((p) => (
                                  <label key={p.key} className="ve-check">
                                    <input type="checkbox" name={p.key} defaultChecked={Boolean(g[p.key])} /> {p.label}
                                  </label>
                                ))}
                              </fieldset>
                              <div className="ve-actions"><Submit className="ve-btn ve-btn--small ve-btn--secondary">Save permissions</Submit></div>
                            </form>
                            <form action={revokeCaregiverAction}>
                              <input type="hidden" name="family_id" value={id} />
                              <input type="hidden" name="child_id" value={c.id} />
                              <input type="hidden" name="user_id" value={g.user_id} />
                              <Submit className="ve-linkbtn ve-linkbtn--danger">Remove {g.display_name}&apos;s access to {c.first_name}</Submit>
                            </form>
                            </details>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        </section>

        <section className="ve-card ve-box" aria-labelledby="inv-h">
          <h2 id="inv-h">Invite someone</h2>
          <p className="ve-muted">Each invitation is for one email address, chosen children, and the permissions you tick. Nobody gets access to a child they aren&apos;t invited for.</p>
          <form action={inviteAction} className="ve-stack">
            <input type="hidden" name="family_id" value={id} />
            <div className="ve-form-grid">
              <div className="ve-field">
                <label className="ve-label" htmlFor="inv-kind">Inviting</label>
                <select id="inv-kind" name="kind" className="ve-select" defaultValue="caregiver">
                  <option value="account_holder">Account holder (parent who manages the account)</option>
                  <option value="co_guardian">Another parent or guardian</option>
                  <option value="caregiver">Caregiver (nanny, grandparent, sitter)</option>
                </select>
              </div>
              <div className="ve-field">
                <label className="ve-label" htmlFor="inv-email">Email</label>
                <input id="inv-email" name="email" type="email" className="ve-input" required placeholder="name@test.invalid" />
              </div>
              <div className="ve-field">
                <label className="ve-label" htmlFor="inv-rel">Relationship</label>
                <input id="inv-rel" name="relationship" className="ve-input" placeholder="nanny, grandparent, parent" />
              </div>
              <div className="ve-field">
                <label className="ve-label" htmlFor="inv-house">Household</label>
                <select id="inv-house" name="household_id" className="ve-select">
                  <option value="">Not specified</option>
                  {d.households.map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}
                </select>
              </div>
            </div>
            <fieldset className="ve-toggles">
              <legend>For which children</legend>
              {d.children.map((c) => (
                <label key={c.id} className="ve-check"><input type="checkbox" name="child_ids" value={c.id} /> {c.first_name}</label>
              ))}
            </fieldset>
            <fieldset className="ve-toggles">
              <legend>Caregiver permissions (for each chosen child)</legend>
              {PERMISSIONS.map((p) => (
                <label key={p.key} className="ve-check"><input type="checkbox" name={p.key} defaultChecked={p.key === "can_view_plan"} /> {p.label}</label>
              ))}
            </fieldset>
            <label className="ve-check"><input type="checkbox" name="can_manage_caregivers" /> Guardians only: can invite and manage caregivers</label>
            <div className="ve-actions"><Submit className="ve-btn">Send invitation</Submit></div>
          </form>
          {d.invitations.length > 0 && (
            <>
              <h3 className="ve-label" style={{ margin: 0, fontFamily: "var(--ve-font-body)" }}>Waiting to be accepted</h3>
              <ul className="ve-list">
                {d.invitations.map((i) => (
                  <li key={i.id} className="ve-row">
                    <span>{i.email} · {i.kind.replace("_", " ")}{i.children ? ` · ${i.children}` : ""} · expires {shortDate(i.expires_at)}</span>
                    <form action={revokeInvitationAction}>
                      <input type="hidden" name="family_id" value={id} />
                      <input type="hidden" name="invitation_id" value={i.id} />
                      <Submit className="ve-linkbtn ve-linkbtn--danger">Withdraw</Submit>
                    </form>
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>

        <div className="ve-grid">
          <section className="ve-card ve-box" aria-labelledby="child-h">
            <h2 id="child-h">Add a child</h2>
            <form action={addChildAction} className="ve-stack-sm">
              <input type="hidden" name="family_id" value={id} />
              <div className="ve-field">
                <label className="ve-label" htmlFor="ch-first">First name</label>
                <input id="ch-first" name="first_name" className="ve-input" required maxLength={40} />
              </div>
              <div className="ve-field">
                <label className="ve-label" htmlFor="ch-month">Birth month</label>
                <p className="ve-hint">Month only. We never store a full date of birth.</p>
                <input id="ch-month" name="birth_month" type="month" className="ve-input" />
              </div>
              {d.members.length > 0 ? (
                <fieldset className="ve-stack-sm">
                  <legend className="ve-label">Parents or guardians of this child</legend>
                  {d.members.map((m) => (
                    <label key={m.user_id} className="ve-check">
                      <input type="checkbox" name="guardian_ids" value={m.user_id} defaultChecked={m.role === "account_holder"} />{" "}
                      {m.display_name}{m.role === "account_holder" ? " (account holder)" : ""}
                    </label>
                  ))}
                </fieldset>
              ) : (
                <p className="ve-hint">No one has joined this family account yet. Add children once the account holder accepts, so they can be linked as a parent.</p>
              )}
              <fieldset className="ve-stack-sm">
                <legend className="ve-label">First learning profile (optional)</legend>
                <p className="ve-hint">Separate items with commas. The family can add to these in My Explorer.</p>
                <div className="ve-field"><label className="ve-label" htmlFor="ch-int">Interests</label>
                  <input id="ch-int" name="interests" className="ve-input" maxLength={300} placeholder="e.g. bugs, puddles, drawing" /></div>
                <div className="ve-field"><label className="ve-label" htmlFor="ch-goal">Goals for the first weeks</label>
                  <input id="ch-goal" name="goals" className="ve-input" maxLength={300} placeholder="e.g. counting to ten, taking turns" /></div>
                <div className="ve-field"><label className="ve-label" htmlFor="ch-pref">What helps them learn</label>
                  <input id="ch-pref" name="preferences" className="ve-input" maxLength={300} placeholder="e.g. short sessions, moving around" /></div>
              </fieldset>
              <div className="ve-actions"><Submit className="ve-btn ve-btn--secondary">Add child</Submit></div>
            </form>
          </section>
          <section className="ve-card ve-box" aria-labelledby="house-h">
            <h2 id="house-h">Households</h2>
            <p className="ve-muted">Separate homes, for example two parents who live apart or a grandparent&apos;s house. A household never changes what anyone can see.</p>
            {d.households.length > 0 && <ul className="ve-list">{d.households.map((h) => <li key={h.id}>{h.name}</li>)}</ul>}
            <form action={addHouseholdAction} className="ve-inline-form">
              <input type="hidden" name="family_id" value={id} />
              <div className="ve-field">
                <label className="ve-label" htmlFor="h-name">Household name</label>
                <input id="h-name" name="name" className="ve-input" required maxLength={60} placeholder="e.g. Oak Street" />
              </div>
              <Submit className="ve-btn ve-btn--secondary">Add</Submit>
            </form>
          </section>
        </div>

        <section aria-labelledby="msg-h" className="ve-card ve-box ve-stack-sm">
          <header><h2 id="msg-h">Conversations</h2><Link className="ve-textlink" href="/admin/messages">All messages</Link></header>
          <ThreadList threads={d.threads} base="/admin/messages" />
          <details>
            <summary className="ve-textlink">Start a conversation with this family</summary>
            <form action={staffStartThreadAction} className="ve-form" style={{ marginTop: "0.75rem" }}>
              <input type="hidden" name="family_id" value={id} />
              <div className="ve-form-grid">
                <div className="ve-field">
                  <label className="ve-label" htmlFor="m-child">About</label>
                  <select id="m-child" name="child_id" className="ve-input">
                    {d.children.map((c) => <option key={c.id} value={c.id}>{c.first_name}</option>)}
                    <option value="">The whole family (guardians only)</option>
                  </select>
                </div>
                <div className="ve-field">
                  <label className="ve-label" htmlFor="m-aud">Who can read it</label>
                  <select id="m-aud" name="audience" className="ve-input">
                    <option value="circle">Everyone caring for the child</option>
                    <option value="private">Guardians and the team only</option>
                  </select>
                </div>
              </div>
              <div className="ve-field"><label className="ve-label" htmlFor="m-subj">Subject</label><input id="m-subj" name="subject" className="ve-input" required maxLength={120} /></div>
              <div className="ve-field"><label className="ve-label" htmlFor="m-body">Message</label><textarea id="m-body" name="body" className="ve-textarea" rows={4} required maxLength={5000} /></div>
              <div className="ve-actions"><Submit className="ve-btn">Send</Submit></div>
            </form>
          </details>
        </section>

        <div className="ve-grid">
          <section aria-labelledby="forms-h" className="ve-card ve-box ve-stack-sm">
            <header><h2 id="forms-h">Forms</h2><Link className="ve-textlink" href="/admin/forms">Form library</Link></header>
            {d.forms.length === 0 ? <p className="ve-empty">No forms sent yet.</p> : (
              <ul className="ve-list" data-testid="family-forms">
                {d.forms.map((f) => (
                  <li key={f.id} className="ve-row">
                    <Link className="ve-textlink" href={`/admin/forms/requests/${f.id}`}>{f.title}{f.child ? ` · ${f.child}` : ""}{f.assignee ? ` · for ${f.assignee}` : ""}</Link>
                    <span className={`ve-tag${f.status === "submitted" ? " ve-tag--draft" : f.status === "accepted" ? " ve-tag--forest" : ""}`}>{STAFF_FORM_STATUS[f.status]}</span>
                  </li>
                ))}
              </ul>
            )}
            {d.templates.length > 0 && (
              <form action={sendFormAction} className="ve-form">
                <input type="hidden" name="family_id" value={id} />
                <div className="ve-field">
                  <label className="ve-label" htmlFor="sf-t">Send a form</label>
                  <select id="sf-t" name="template_id" className="ve-input">
                    {d.templates.map((t) => <option key={t.id} value={t.id}>{t.title} ({t.scope === "child" ? "one child" : "whole family"})</option>)}
                  </select>
                </div>
                <div className="ve-form-grid">
                  <div className="ve-field">
                    <label className="ve-label" htmlFor="sf-c">For (child forms only)</label>
                    <select id="sf-c" name="child_id" className="ve-input">
                      <option value="">Whole family</option>
                      {d.children.map((c) => <option key={c.id} value={c.id}>{c.first_name}</option>)}
                    </select>
                  </div>
                  <div className="ve-field"><label className="ve-label" htmlFor="sf-d">Return by (optional)</label><input id="sf-d" name="due_on" type="date" className="ve-input" /></div>
                </div>
                <div className="ve-field">
                  <label className="ve-label" htmlFor="sf-a">Who answers it</label>
                  <select id="sf-a" name="assignee_id" className="ve-input" defaultValue="">
                    <option value="">The guardians (any of them)</option>
                    <optgroup label="Guardians (any form)">
                      {d.members.map((m) => <option key={m.user_id} value={m.user_id}>{m.display_name}</option>)}
                    </optgroup>
                    <optgroup label="Caregivers (that child's forms only)">
                      {[...new Map(d.caregivers.map((c) => [c.user_id, c])).values()].map((c) => (
                        <option key={c.user_id} value={c.user_id}>{c.display_name} ({c.relationship})</option>))}
                    </optgroup>
                  </select>
                  <p className="ve-hint">An assigned person is the only one who can fill it in. Guardians can always see their child&apos;s forms.</p>
                </div>
                <div className="ve-actions"><Submit className="ve-btn ve-btn--secondary">Send form</Submit></div>
              </form>
            )}
          </section>

          <section aria-labelledby="docs-h" className="ve-card ve-box ve-stack-sm">
            <h2 id="docs-h">Documents</h2>
            {d.docs.length === 0 ? <p className="ve-empty">No documents yet.</p> : (
              <ul className="ve-list" data-testid="family-docs">
                {d.docs.map((doc) => (
                  <li key={doc.id} className="ve-row">
                    <a className="ve-textlink" href={`/api/files/${doc.id}`}>{doc.filename}</a>
                    <span className="ve-meta">{doc.form ? `Answer to "${doc.form}"` : DOC_KIND[doc.kind]}{doc.child ? ` · ${doc.child}` : ""}{doc.shared_with ? ` · shared with ${doc.shared_with}` : ""} · {shortDate(doc.created_at)}</span>
                    {s.staffRole !== "educator" && !doc.form && canBeFillable(doc.filename) && <MakeFillable id={doc.id} source="document" back={`/admin/families/${id}`} />}
                  </li>
                ))}
              </ul>
            )}
            <form action={staffUploadDocumentAction} className="ve-form">
              <input type="hidden" name="family_id" value={id} />
              <div className="ve-form-grid">
                <div className="ve-field">
                  <label className="ve-label" htmlFor="ud-k">Type</label>
                  <select id="ud-k" name="kind" className="ve-input">
                    <option value="learning_packet">Learning packet</option>
                    <option value="consent_form">Consent form</option>
                    <option value="family_document">Family document</option>
                  </select>
                </div>
                <div className="ve-field">
                  <label className="ve-label" htmlFor="ud-c">For</label>
                  <select id="ud-c" name="child_id" className="ve-input">
                    <option value="">Whole family (guardians)</option>
                    {d.children.map((c) => <option key={c.id} value={c.id}>{c.first_name}</option>)}
                  </select>
                </div>
              </div>
              <FileField name="file" label="Files" multiple required hint="Fictional test files only, for now." />
              <label className="ve-check"><input type="checkbox" name="share" value="caregivers" /> Caregivers with document access can see it too</label>
              {d.caregivers.length > 0 && (
                <div className="ve-field">
                  <label className="ve-label" htmlFor="ud-w">Or share it with one caregiver</label>
                  <select id="ud-w" name="shared_with" className="ve-input" defaultValue="">
                    <option value="">No one else</option>
                    {d.caregivers.map((c) => <option key={c.id} value={`${c.child_id}:${c.user_id}`}>{c.display_name} ({c.relationship}, {d.children.find((k) => k.id === c.child_id)?.first_name})</option>)}
                  </select>
                  <p className="ve-hint">Only that caregiver, the child&apos;s guardians and the team will see it.</p>
                </div>
              )}
              <div className="ve-actions"><Submit className="ve-btn ve-btn--secondary">Upload</Submit></div>
            </form>
          </section>
        </div>

        <div className="ve-grid">
          <section className="ve-card ve-box" aria-labelledby="mem-h" id="membership">
            <h2 id="mem-h">Membership</h2>
            {!d.membership ? <p className="ve-meta">No membership yet.</p> : (
              <>
                <p><strong>{PROVISIONAL_PRICES[d.membership.plan_code]?.label ?? d.membership.plan_code}</strong> (provisional) ·{" "}
                  <span className="ve-tag">{MEMBERSHIP_STATUS[d.membership.status] ?? d.membership.status}</span>
                  {d.membership.cancel_at_period_end && <span className="ve-tag ve-tag--clay" style={{ marginLeft: 6 }}>Renewal stopped</span>}</p>
                <p className="ve-meta">{d.membership.good ? "Family resources on." : "Family resources paused; records stay available."}
                  {d.membership.grace_until ? ` Payment grace until ${shortDate(d.membership.grace_until)}.` : ""}</p>
              </>
            )}
            <form action={recordTestBillingAction} className="ve-stack-sm">
              <input type="hidden" name="family_id" value={id} />
              <p className="ve-hint">Test mode: record what a payment provider would report. No money moves and nothing is charged.</p>
              <div className="ve-form-grid">
                <div className="ve-field"><label className="ve-label" htmlFor="tb-kind">Test event</label>
                  <select id="tb-kind" name="kind" className="ve-select">
                    <option value="payment_succeeded">Payment succeeded</option>
                    <option value="payment_failed">Payment failed</option>
                    <option value="payment_recovered">Payment recovered</option>
                    <option value="plan_changed">Plan changed</option>
                    <option value="subscription_started">Membership started</option>
                    <option value="canceled">Membership ended</option>
                  </select></div>
                <div className="ve-field"><label className="ve-label" htmlFor="tb-plan">Plan (for a change or start)</label>
                  <select id="tb-plan" name="plan" className="ve-select" defaultValue="">
                    <option value="">Keep current</option>
                    {Object.entries(PROVISIONAL_PRICES).map(([k, v]) => <option key={k} value={k}>{v.label}: {v.includes}</option>)}
                  </select></div>
              </div>
              <div className="ve-actions"><Submit className="ve-btn ve-btn--small ve-btn--secondary">Record test event</Submit></div>
            </form>
            {d.billing.length > 0 && (
              <ul className="ve-list" data-testid="admin-billing">
                {d.billing.map((b, i) => <li key={i}><p>{b.description || b.kind.replace(/_/g, " ")}{b.amount_cents != null ? ` · ${dollars(b.amount_cents)}` : ""}</p><p className="ve-meta">{shortDate(b.occurred_at)}</p></li>)}
              </ul>
            )}
          </section>

          <section className="ve-card ve-box" aria-labelledby="pt-h" id="planning-time">
            <h2 id="pt-h">Personalized planning time</h2>
            <p className="ve-meta">{d.minutes30} minutes in the last 30 days.</p>
            <form action={logPlanningTimeAction} className="ve-stack-sm">
              <input type="hidden" name="family_id" value={id} />
              <div className="ve-form-grid">
                <div className="ve-field"><label className="ve-label" htmlFor="pt-min">Minutes</label>
                  <input id="pt-min" name="minutes" type="number" min={1} max={600} className="ve-input" required /></div>
                <div className="ve-field"><label className="ve-label" htmlFor="pt-child">Child (optional)</label>
                  <select id="pt-child" name="child_id" className="ve-select" defaultValue="">
                    <option value="">Whole family</option>
                    {d.children.map((c) => <option key={c.id} value={c.id}>{c.first_name}</option>)}
                  </select></div>
              </div>
              <div className="ve-field"><label className="ve-label" htmlFor="pt-note">What it was for</label>
                <input id="pt-note" name="note" className="ve-input" maxLength={300} placeholder="Adapting next week's plan" /></div>
              <div className="ve-actions"><Submit className="ve-btn ve-btn--small ve-btn--secondary">Log time</Submit></div>
            </form>
            {d.time.length > 0 && <ul className="ve-list">{d.time.map((t, i) => <li key={i}><p>{t.minutes} min{t.child ? ` · ${t.child}` : ""}{t.note ? ` · ${t.note}` : ""}</p><p className="ve-meta">{t.who} · {shortDate(t.worked_on)}</p></li>)}</ul>}
          </section>

          {(s.staffRole === "owner" || s.staffRole === "admin") && (
            <section className="ve-card ve-box" aria-labelledby="rec-h" id="recovery">
              <h2 id="rec-h">Account recovery</h2>
              <p className="ve-muted">For a parent or guardian who lost access to their email. One admin opens it after confirming who they are another way; a different admin approves. Approval ends the old account&apos;s access to this family and invites the new address.</p>
              {d.recoveries.map((r) => (
                <div key={r.id} className="ve-panel ve-stack-sm" style={{ padding: "0.75rem 1rem" }} data-testid="recovery-case">
                  <p><strong>{r.who}</strong> → {r.new_email}</p>
                  <p className="ve-meta">Opened by {r.opener} · {shortDate(r.opened_at)} · {r.verification}</p>
                  <div className="ve-row">
                    {r.mine ? <span className="ve-meta">Waiting for a different admin to approve.</span> : (
                      <form action={approveRecoveryAction}><input type="hidden" name="family_id" value={id} /><input type="hidden" name="id" value={r.id} />
                        <Submit className="ve-btn ve-btn--small">Approve</Submit></form>
                    )}
                    <form action={cancelRecoveryAction}><input type="hidden" name="family_id" value={id} /><input type="hidden" name="id" value={r.id} />
                      <Submit className="ve-linkbtn ve-linkbtn--danger">Cancel</Submit></form>
                  </div>
                </div>
              ))}
              {d.members.length > 0 && (
                <details>
                  <summary className="ve-linkbtn">Open a recovery</summary>
                  <form action={openRecoveryAction} className="ve-stack-sm" style={{ marginTop: "0.75rem" }}>
                    <input type="hidden" name="family_id" value={id} />
                    <div className="ve-field"><label className="ve-label" htmlFor="rc-who">Who</label>
                      <select id="rc-who" name="user_id" className="ve-select">{d.members.map((m) => <option key={m.user_id} value={m.user_id}>{m.display_name}</option>)}</select></div>
                    <div className="ve-field"><label className="ve-label" htmlFor="rc-email">Their new email address</label>
                      <input id="rc-email" name="new_email" type="email" className="ve-input" required /></div>
                    <div className="ve-field"><label className="ve-label" htmlFor="rc-ver">How you confirmed it&apos;s them</label>
                      <textarea id="rc-ver" name="verification" className="ve-textarea" required minLength={20} maxLength={2000}
                        placeholder="Called back on the phone number on file and confirmed details from enrollment." />
                      <p className="ve-hint">Never record ID numbers here.</p></div>
                    <div className="ve-actions"><Submit className="ve-btn ve-btn--small ve-btn--secondary">Open recovery</Submit></div>
                  </form>
                </details>
              )}
            </section>
          )}
        </div>
      </div>
    </>
  );
}
