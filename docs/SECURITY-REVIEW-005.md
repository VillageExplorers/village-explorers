# Security review: Directive 005

This review covers the communication, forms, documents and enrollment features, plus the new ones added in this cycle. It lists what was checked, what was found and fixed, and what is still a known limitation.

- All records involved are fictional.
- Tests: `web/db/test/directive005.test.ts` and `billing.test.ts` (database and unit), and `web/scripts/e2e.mjs` (end-to-end).

## Found and fixed

| # | Finding | Fix | Regression test |
|---|---|---|---|
| 1 | **A file saved with a draft form was readable before the form was sent.** It was visible to the team, to the child's other guardians, and to anyone else who could see the form. The draft answers themselves were private; the file wasn't. | Draft files are readable only by their uploader, and only while that person may still answer the form. They join the form when the submitted answer points to them (`documents.form_submitted`). | DB: "a file saved with a draft stays private…". E2E: the team gets 404 before sending and 302 after. |
| 2 | **When a caregiver lost access, forms assigned to them were stranded.** Nobody could answer them, and their unsent draft stayed attached to the form. | When a caregiver, guardian or family-member link ends, a trigger returns the assignment to the guardians and discards that person's unsent draft. | DB: "when a caregiver loses access…". |
| 3 | **Public inquiries had gaps:** no ceiling an attacker couldn't get around, control characters accepted, and the anti-spam stamp could be reused. | The database refuses more than 40 inquiries an hour in total. Control characters are stripped. Link-heavy inquiries are flagged for review. Each form's stamp works once. | DB: "inquiries: control characters stripped…". |
| 4 | **No safe process for a parent who lost access to their email.** | Account recovery needs two different admins, both assigned to the family. Approval ends the old account's sessions and links. Access returns only through a new invitation to the verified new address. | DB: "account recovery: two different assigned admins…". E2E: the admin who opened it can't approve it. |
| 5 | **Using an MFA recovery code was silent.** | Every use now alerts the other owners and admins. | DB: notifications test. |
| 6 | **Family resources (new) had to follow membership without hiding records.** | Resources need the `family_resources` entitlement from a membership in good standing. Anything in a plan published to the child stays readable. | DB: "membership: family resources need the entitlement; a lapse never hides the family's records". |
| 7 | **A missing Around the Table card type passed the constraint check** (found while writing tests). | The check now treats a missing card type as invalid. | DB: "resources: staff publish…". |

## Checked, and holds

- **The displayed recipient list matches actual access.**
  - `thread_people()` lists exactly the candidates for whom `can_see_thread()` is true.
  - Notification and email recipients come from the same function.
  - Tests cover admin-only threads, the nanny, Ada and an outsider.
- **Private messages and restricted staff access.**
  - Admin-only threads are visible only to their writer (while they keep access) and to owners and admins.
  - Educators and other guardians can't see them.
  - Activity-help requests use the private audience, so caregivers can't read a guardian's request.
- **Revoked caregivers.** On their very next request they lose documents, highlights, favorites (the resources become unreadable), notifications about the child, threads, plans and forms (DB and E2E).
- **Blended families.** A step-parent on the account (Jordan) sees none of another child's highlights, forms, plan notifications or child threads. Family-level items stay shared with family members, by design (ARCHITECTURE D15).
- **Highlights.** "Bianca and Alex only" means exactly that, even for guardians. Photo highlights also need photo-storage consent, and withdrawing consent hides them immediately.
- **Technical administration.**
  - A technical administrator sees health, usage and support requests.
  - They see no families, children, documents, threads, plans or forms, and no business figures (`ops_center()` is for owners and admins).
  - Support requests are private to the person who sent them and to technical staff.
- **The founders' dashboard** carries counts, family names and staff names, never children's names. A test checks this.
- **Notifications.**
  - Only the database writes them.
  - People can't create or edit them.
  - Each one is shown only while its reader still has access to the family or child it concerns.
- **Billing.**
  - Live keys and live events are refused twice: by the webhook and by the database.
  - Only the account holder can cancel.
  - Billing history is visible to the account holder and the team, not to other guardians or caregivers.
- **Signed-out visitors** have no table grants. None of this cycle's functions is executable by them, and server-only functions aren't executable by signed-in people either.

## Known limitations

Status updated in Directive 006 (see `OPERATIONAL-READINESS-REPORT.md`). Items 1, 3 and 4 are resolved.

1. **Resolved (006):** files are now streamed by the app after an access check on every request; no signed link is handed out. *Original note:* **File links already issued stay valid for up to 60 seconds.** If access or consent is withdrawn after someone opened a file, the signed URL they already received works until it expires. Neither Supabase Storage signed URLs nor the local equivalent can be revoked early. Every *new* request is checked against current access, and after revocation the app returns 404. Shortening the window further would break slow mobile downloads.
2. **A file already downloaded can't be taken back.** No web system can do this; consent wording should say so.
3. **Resolved (006):** the address is trusted only through `VE_TRUSTED_PROXY`; without it, per-address limits are skipped and the per-email and database-wide limits apply. A burst of inquiries is now flagged rather than refused. *Original note:* **Rate limiting by IP address trusts `x-forwarded-for`.** That is correct behind Vercel, which sets the header, but spoofable on other hosts. The database-wide hourly ceiling is the backstop.
4. **Resolved (006):** replaced files are deleted when the draft is saved, and a daily clean-up removes abandoned ones. *Original note:* **Unused draft files stay in storage.** If someone replaces a file before sending, the old one stays in storage, invisible to everyone else. A clean-up job is still to do.
5. **Account recovery is a process, not a guarantee.** It relies on the two admins really verifying the person. The verification note must never contain ID numbers.
6. **Hosted behaviour isn't proven yet.** Supabase Auth, Storage, network settings and email sending can only be confirmed on the real project (SUPABASE-INTEGRATION.md, section 11).
7. **Emails for notifications are held, not sent.** Sending needs approval, provider setup and wording review.
8. **Technical staff see the requester's name only if their profile is visible to them.** Today that shows "Someone". Replies go through the portal, so no contact details are needed.
