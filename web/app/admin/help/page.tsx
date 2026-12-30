import Link from "next/link";
import { Submit } from "@/components/app/Submit";
import { Flash } from "@/components/app/Flash";
import { asSessionUser, requireStaff } from "@/lib/auth/session";
import { asUser } from "@/lib/db/server";
import { DeptIcon } from "@/components/admin/DeptIcon";
import { departmentsFor } from "@/lib/admin/departments";
import { tourStepAction } from "../resource-actions";

export const metadata = { title: "Help and tour" };

// The fictional test family every development database starts with.
const FERN = "00000000-0000-4000-8000-0000000000f1";
const JUNIPER_WEEK = "00000000-0000-4000-8000-000000000301";

const STEPS = [
  { key: "families", title: "Meet a family", href: `/admin/families/${FERN}`,
    text: "Open the Fernhollow family (fictional). See each child, their parents and caregivers, and what each caregiver may see. Parents are linked to each child separately, so blended families stay private." },
  { key: "week", title: "Look at a child's week", href: `/admin/plans/${JUNIPER_WEEK}`,
    text: "Juniper's week: the activities, the day each one is scheduled, this week's Around the Table card and the Weekend Preview note. Publishing a week tells the family it's ready." },
  { key: "library", title: "Write once in the Learning library", href: "/admin/library",
    text: "An activity is written once, with versions by age, and reused in any child's week. 'Try it another way' and related resources are set on each activity." },
  { key: "resources", title: "Publish a family resource", href: "/admin/resources",
    text: "Pick a collection, add a card or idea, use 'Preview as a family', then Publish. Drafts are never seen by families." },
  { key: "content", title: "Decide on sample content", href: "/admin/content",
    text: "Everything written for testing is listed in one place. Edit it into your own words and mark it as yours, or archive it. Sample content can't go live." },
  { key: "feedback", title: "Answer caregiver feedback", href: "/admin/feedback",
    text: "Notes and weekly check-ins from parents and caregivers. Reply, mark them reviewed, and adapt the next activity for that child." },
  { key: "forms", title: "Send a form and review answers", href: "/admin/forms",
    text: "Send a form to a family or to one caregiver, then accept it or send it back with a note. Families see 'Revision required' with your note." },
  { key: "messages", title: "Reply to a message", href: "/admin/messages",
    text: "Every conversation shows exactly who can read it. 'Owners and admins only' notes stay between the writer, Bianca and Alex." },
  { key: "enrollment", title: "Take an inquiry to enrollment", href: "/admin/inquiries",
    text: "Approve enrollment, Create family and invite (the parent gets an invitation), add the children with their parents linked, then Mark as enrolled." },
  { key: "operations", title: "Check the business", href: "/admin/operations",
    text: "Enrollment, memberships, what's waiting, content, the team, planning time and costs. Each number says whether it's measured or entered by hand." },
];

const TASKS: [string, string][] = [
  ["Add a new family", "Families & Enrollment → Enrollment → open the inquiry → Approve enrollment → Create family and invite. The parent receives an invitation by email; once they accept, use Add a child on the family's page and tick their parent, then Mark as enrolled."],
  ["Invite a nanny or grandparent", "Families & Enrollment → the family → Invite someone → Caregiver. Choose the child or children and exactly what they may see and do. You can change it or remove access at any time; it takes effect immediately."],
  ["Plan a child's week", "Learning Studio → Weekly planner → Plan it, on the child's row. Add activities from the library, set a day for each, add a personal note if helpful, choose this week's Around the Table card, then Publish."],
  ["Publish a resource", "Resource Library → Family resources → choose the collection → New → Save as draft → Preview as a family → Publish."],
  ["Replace a sample", "Resource Library → Content review → Edit. Rewrite it in your own words, save, then 'Mark as ours'. Or Archive it."],
  ["Send a form", "Families & Enrollment → the family → Forms → Send form. Choose the child and, if you like, the one person who should answer."],
  ["A parent lost access to their email", "Families & Enrollment → the family → Account recovery → Open a recovery → Open recovery. Confirm who they are another way first (a call back on the number you have). A different owner or admin approves it."],
  ["A family wants to cancel", "They can cancel from their Account page; it stops the next renewal and keeps their records. You'll get a notification. Payments are in test mode until you approve live payments."],
  ["A family asks to delete their data", "They request it from their Account page. After 30 days, an assigned admin completes it from the family's page. A record that the deletion happened is kept, without details."],
  ["Something technical is wrong", "Settings & Permissions → Health and support shows whether the platform is working. Families' technical help requests arrive there too. Anything you can't resolve: see 'When to ask the developer' below."],
];

const DEVELOPER: string[] = [
  "Creating or changing hosting, database, email or payment accounts, and anything involving keys or passwords for them.",
  "Applying a database update (migration), restoring a backup, or rolling back a release.",
  "A team member who lost both their authenticator and their recovery codes.",
  "Changing what a membership tier includes, or switching on live payments or real notification emails (also needs your approval).",
  "Anything the Health page marks with a red ✕.",
];

/* For Bianca and Alex: an optional tour with fictional records, the most
   common tasks in plain steps, and what needs a developer. */
export default async function Help({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  const sp = await searchParams;
  const s = await requireStaff();
  const done = new Set(await asUser(asSessionUser(s), async (q) =>
    (await q.query<{ step: string }>("select step from staff_onboarding where user_id = auth.uid()")).rows.map((r) => r.step)));
  const admin = s.staffRole === "owner" || s.staffRole === "admin";
  const departments = departmentsFor({ admin, owner: s.staffRole === "owner", technical: false });
  const count = STEPS.filter((x) => done.has(x.key)).length;

  return (
    <>
      <div className="ve-page-head">
        <div>
          <h1>Help and tour</h1>
          <p className="ve-muted">A short tour of the portal using fictional families, the everyday tasks step by step, and what to hand to the developer.</p>
        </div>
      </div>
      <Flash ok={sp.ok} error={sp.error} />
      <div className="ve-stack">
        <section aria-labelledby="tour-h" id="tour" className="ve-stack-sm">
          <h2 id="tour-h" className="ve-h3" style={{ margin: 0 }}>Founder tour <span className="ve-meta">({count} of {STEPS.length} done, optional)</span></h2>
          <p className="ve-muted">Everything in the test environment is fictional, so explore freely: nothing reaches a real family. Tick each step off when you&apos;ve tried it.</p>
          <ol className="ve-tour" data-testid="tour">
            {STEPS.map((x) => (
              <li key={x.key} className={done.has(x.key) ? "done" : ""}>
                <h2>{x.title}</h2>
                <p className="ve-muted">{x.text}</p>
                <div className="ve-row" style={{ justifyContent: "flex-start" }}>
                  <Link className="ve-btn ve-btn--small" href={x.href}>Open</Link>
                  <form action={tourStepAction}>
                    <input type="hidden" name="step" value={x.key} /><input type="hidden" name="done" value={done.has(x.key) ? "0" : "1"} />
                    <Submit className="ve-linkbtn">{done.has(x.key) ? "Mark as not done" : "Mark as done"}</Submit>
                  </form>
                </div>
              </li>
            ))}
          </ol>
        </section>

        <section className="ve-card ve-box" aria-labelledby="where-h">
          <h2 id="where-h">What each department is for</h2>
          <ul className="ve-depts" data-testid="departments">
            {departments.map((x) => (
              <li key={x.key}><DeptIcon dept={x.key} size={40} />
                <div><Link className="ve-textlink" href={x.pages[0].href}>{x.label}</Link><p className="ve-muted">{x.about}</p></div></li>
            ))}
          </ul>
        </section>

        <section className="ve-card ve-box ve-help" aria-labelledby="tasks-h">
          <h2 id="tasks-h">Everyday tasks</h2>
          <dl>{TASKS.map(([t, d]) => <div key={t}><dt>{t}</dt><dd>{d}</dd></div>)}</dl>
        </section>

        <section className="ve-card ve-box ve-help" aria-labelledby="dev-h">
          <h2 id="dev-h">When to ask the developer</h2>
          <ul>{DEVELOPER.map((t) => <li key={t}>{t}</li>)}</ul>
          <p className="ve-meta">The full operating guide is in the project documents (docs/FOUNDER-OPERATING-GUIDE.md).</p>
        </section>
      </div>
    </>
  );
}
