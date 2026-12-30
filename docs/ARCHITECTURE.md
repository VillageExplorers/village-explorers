# Village Explorers: architecture and decisions

Development Directive 001, started 27 Nov 2026. Phase 1 is the public website and a reusable design foundation. The family and admin portals are reserved as routes but not built.

## Repository layout

```
village-explorers/          git repo (own history, separate from astroe-group)
  homepage-system.html      approved homepage design system (reference, do not overwrite)
  platform-blueprint.html   platform blueprint proposal (reference, do not overwrite)
  logo/                     final logo system A: source of truth for every logo file
  docs/                     this file
  web/                      the Next.js application
    app/(public)/           public website routes
    app/portal/             family portal (placeholder, not built)
    app/admin/              admin portal (placeholder, not built)
    components/             site shell, home sections, forms, illustrations, ui
    content/site.ts         starting public copy; published edits come from the admin portal (D24)
    styles/tokens.css       design tokens shared by every environment
    styles/components.css   reusable buttons, badges, forms, notices, layout
    scripts/sync-brand.mjs  copies approved logo files into web/public/brand
```

## Decisions

### D1. One Next.js application for all three environments

**Decision.** The public website, family portal and admin portal live in one Next.js (App Router, TypeScript) app, separated by route: `/` and the public pages in the `(public)` route group, `/portal/*` for families, `/admin/*` for Bianca and Alex.

**Why.** The directive asks for a unified backend, one authentication system and role-based permissions. One app gives one session, one permission model, one set of design tokens and one deploy. Server components keep the public pages static and fast, and server actions or route handlers can become the backend without a second service. Splitting into separate apps would mean sharing auth and tokens across repos with no benefit at this size.

**Revisit if** the admin tooling grows heavy enough to need its own release cycle.

### D2. Separate git repository for Village Explorers

**Decision.** `village-explorers/` is its own git repo. `main` holds the approved design references; development happens on `phase-1-public-site`.

**Why.** It is a different business from ASTRŒ Group, whose website repo this folder sits inside. Its own history keeps client work, access and future hosting independent. The parent repo sees the folder as untracked; it should be added to the parent's `.gitignore` or moved out when convenient.

### D3. Plain CSS with shared tokens, no UI framework

**Decision.** `styles/tokens.css` defines the palette, inks, tints, type scale, spacing and radii. `styles/components.css` defines reusable `ve-` classes. Page sections use CSS modules.

**Why.** The brand is specific (Fraunces axes, step-shadow buttons, hill transitions) and a utility framework or component kit would pull it toward a template look. Tokens in CSS variables carry straight into the portals.

### D4. Logo files are copied, never redrawn

**Decision.** `npm run brand:sync` (also run before `dev` and `build`) copies the approved production SVGs and favicons from `../logo` into `web/public/brand` and `web/app`. Logos render as `<img>` of those files.

**Why.** Logo system A is final. Copying keeps one source of truth and makes any accidental edit in `public/brand` get overwritten on the next build.

### D5. Fonts self-hosted through next/font

**Decision.** Fraunces (with SOFT, WONK and opsz axes, roman and italic) and Nunito Sans load through `next/font/google`.

**Why.** Files are downloaded at build time and served from the site, so visitors make no request to Google and text does not shift on load.

### D6. Illustration language

**Decision.** Flat layered hills, round canopies and pines, scattered leaves and a dotted honey trail that thins as it recedes. Core colours and tints only; no outlines, no gradients, no characters. Components live in `components/illustrations/Woodland.tsx`.

**Why.** It extends the logo's idea of a trail into the distance without reusing or altering the mark, and the same parts can scale down to activity cards, printables and portal empty states. No mascot or new symbol has been introduced.

### D7. Photography

**Decision.** No stock photography. Where a real photo belongs (founders), the page shows a labelled placeholder.

**Why.** The directive asks for authentic photography and no corporate stock. Real photos of Bianca, Alex and families need to be supplied, with consent for any child shown.

## What is unfinished, on purpose

| Area | State | Before it can be finished |
|---|---|---|
| Hosted environments | Everything runs locally. Supabase, Vercel, Resend and Stripe are approved but no accounts exist yet (see D18). | Company-owned accounts created by Bianca or Alex, then the D18 setup steps. |
| Family inquiry form | Interface and validation only. Submitting stores nothing, and says so. | A server action, an inquiries table, spam protection, a reviewed privacy notice. |
| Payments | No checkout. Admins set membership status. `assertStripeTestMode()` refuses any live key. | Stripe test-mode account; Checkout and a signed webhook that updates `family_memberships`. |
| Messages | Tables and policies exist (family to team). No screens. The mockup's caregiver-to-caregiver threads are not modelled. | Decide who may message whom, per child. |
| Fillable versions of scans | PDF and Word documents with real text become draft forms (docs/UPLOADS.md). | Reading scanned pages needs text recognition, not built. |
| Founder photos | Authentic photographs (web/public/founders). | Done. |
| Search indexing | The whole site is `noindex`. | Remove the robots setting in `app/layout.tsx` at launch. |

## Phase 2: platform data layer (local, not provisioned)

Everything below runs locally on fictional records. No hosted service has been created.

### D8. Postgres with row-level security is the authorization boundary

All family, child and admin data lives in Postgres. Every table has row-level security forced on. The app never queries family data as the database owner: `lib/db/withUser.ts` opens a transaction as the low-privilege `authenticated` role with the verified user id set, so the database decides which rows exist. `requireChildPermission()` gives server code an early, readable refusal using the same `child_perm()` function the policies use, so the two layers cannot drift. Hiding a button is never the control.

### D9. Access is per child, through two doors

- `family_members`: account holder and co-guardians. Guardians see every child in their family. Only the account holder manages caregivers and billing.
- `child_caregivers`: one row per adult per child with its own flags (view plan, log observations, view or upload photos, view support needs, view documents, message the team). Revoking flips the row and access ends on the next query.
- `households` let guardians and caregivers live in separate homes without changing what they can see.
- Support needs sit in their own table with a stricter policy. Caregivers without that permission get only the short `caregiver_guidance` text.
- Photos need the permission, current photo-storage consent, consent to share with caregivers (for non-guardians), and the uploader's choice of "Bianca only" or "Bianca and approved caregivers" from the mockup.

### D10. Invitations, consent and audit

- Invitations store only a SHA-256 hash of the emailed token, expire, work once, and only for the invited email address.
- Consent records and the audit log are append-only. A trigger blocks edits even by the database owner. Withdrawing consent inserts a new row.
- Triggers write an audit row for every change to guardians, children, caregiver links, support needs, invitations, documents, consent, memberships, plans and staff.

### D11. Library built for reuse

`master_resources` → `resource_adaptations` (age band or participation style) → `plan_items` in a child's `weekly_plan`, with an optional child-specific note. `duplicate_master()` copies a master and its adaptations as drafts for personalising. Families see only published content and published plans.

### D12. Proposed hosting (needs approval before anything is created)

| Need | Proposal | Why |
|---|---|---|
| Database, auth, file storage | Supabase (managed Postgres + Auth + Storage) | The migrations here already target its `auth.uid()` and `authenticated` role, so the RLS policies move over unchanged. One service covers sign-in, private storage with signed URLs and backups. |
| Sign-in | Email one-time link or code for families and caregivers; required authenticator-app MFA for staff | No passwords for families to forget; stronger protection for accounts that see every family. |
| App hosting | Vercel | Native host for Next.js. The Hobby plan is for non-commercial use, so a paying business needs Pro. |
| Email | Resend | Invitations and notices; generous free tier. |
| Payments | Stripe, test mode first | Card data never touches our database; a webhook updates `family_memberships`. |

Approved in Directive 003; D18 says what exists today.

Local development needs none of these: `lib/db/local.ts` runs real Postgres in-process (PGlite) with a local-only auth shim in `db/local/`, which must never be applied to a hosted database.

## Directive 003: authentication, portals and the learning cycle

### D13. Authentication runs locally, using Supabase's model

`lib/auth/service.ts` is a local sign-in service over the tables in `db/local/0001_local_auth_service.sql`. It uses the same database interface as Supabase Auth (`auth.uid()`, `auth.jwt()->>'aal'`, the `authenticated` role), so it can be replaced by Supabase Auth without changing the database rules.

- **Passwordless sign-in:** a 6-digit code and a one-time link.
  - Both expire in 10 minutes and work once.
  - Only hashes are stored, never the code or link.
  - Entering the code also verifies the email address.
  - The link opens a page with a button, so email scanners can't use it up.
- **No account discovery:** an email with no account gets the same response, and no email is sent.
- **Rate limits:**
  - 3 code requests per email per 10 minutes, and 20 per IP address per hour.
  - 10 code checks per email per hour, and 5 tries per code.
  - 6 MFA tries per 15 minutes.
- **Sessions:**
  - The cookie holds 32 random bytes and is HttpOnly, SameSite=Lax, and Secure in production. Only a hash of it is stored.
  - Families: 30 days, ending after 14 days without use.
  - Staff: 12 hours, ending after 2 hours without use.
  - Every change in sign-in level issues a new token.
  - Sign-out ends the session on the server too. "Sign out on every device" ends all of them.
- **Mandatory staff MFA:** an authenticator app (TOTP).
  - The secret is stored encrypted, and a code can't be used twice.
  - 8 single-use recovery codes are issued.
  - Using a recovery code removes the old authenticator, signs out other devices and requires setting up a new one.
- **Family account recovery:** the family's email is the way back in. If they lose access to it, staff verify them another way. This is a process; there is no screen for it yet.
- **Routing:** `proxy.ts` only checks that a session cookie exists. Each layout checks the session again (`requireStaff`, `requireFamilySession`), and the database checks every row.
- **Development mailbox:** `/dev/mail` shows emails sent to fictional accounts. It returns 404 in production builds.

### D14. Staff access is assigned, recorded and needs MFA

- `is_staff()` is true only for an active staff member whose session passed MFA (aal2).
- Staff see a family's records only through `staff_assignments`, which records who, which family, why, when, and when it ended.
- Admins see the family directory (family names, membership, account holder). They can assign themselves to a family with a written reason, and every assignment is audited.
- Educators see only the families they are assigned to.
- Only owners and admins can read the audit log.
- Database ownership is never used for family data. App code reaches family records only through `asUser()`.

### D15. Guardianship is per child

`child_guardians` gives each guardian explicit access to specific children, with a separate "can manage caregivers" flag for each child. This supports blended families:

- A step-parent can be on the family account without seeing a partner's child.
- A co-guardian can see a child without managing that child's caregivers.

Family-level items (consent history, family documents, membership) stay with family members.

### D16. The learning cycle

- `plan_items.scheduled_on` drives "today's activity".
- `plan_item_progress` is a materials checklist shared by everyone caring for the child.
- `activity_completions` record how the child joined in: dove right in, joined some, watched, or not today. Never a score.
- Observations also record interests and discoveries.
- `weekly_checkins` collect a short note once a week.
- Staff review observations and check-ins, with an optional reply the family sees.
- `personalize_adaptation()` writes a version of an activity for one child, linked to the observation that prompted it. It goes live only when the plan that uses it is published.

### D17. Data lifecycle

- **Export:** `export_family_data()` runs with the requester's own permissions, so each adult downloads exactly what they can already see. Storage paths are left out. Endpoint: `/api/families/[id]/export`.
- **Deletion:**
  - The account holder requests it. There is a 30-day grace period, and the request can be cancelled.
  - After that, an assigned admin purges the family. All family rows are deleted, the family's audit details are redacted, and its consent history is removed.
  - The purge returns the stored files to delete and any accounts left with no links.
  - A record that the deletion happened is kept, with no details.
  - This is the only exception to the append-only rules, and it applies only to the family being purged.
- **Membership:** membership status never blocks access to existing records. Entitlements only limit adding children and caregivers.
- **Retention:** how long records are kept after an account closes is not set yet. It needs a decision and a legal review.

### D18. Infrastructure today and what it will cost

Nothing hosted has been created. The Supabase, Vercel, Resend and Stripe accounts should belong to Village Explorers, not to an individual or to ASTRŒ Group. Creating them needs Bianca or Alex to sign up, so they were not created here. Vercel's free Hobby plan doesn't allow commercial use, so the app stays local until Vercel Pro is approved.

| Service | Now | Private test environment, once accounts exist | At launch (estimate; check pricing before buying) |
|---|---|---|---|
| Supabase | Not used; PGlite locally | Free plan, with separate `ve-dev` and `ve-staging` projects | Pro, about $25/month (backups, no pausing) |
| Vercel | Not used | Not allowed on Hobby for a business; stay local or approve Pro | Pro, about $20 per seat per month |
| Resend | Not used; `/dev/mail` instead | Free tier, about 3,000 emails/month | Free, or about $20/month for more volume |
| Stripe | Not used | Test mode only, no cost | No monthly fee; about 2.9% + 30¢ per card payment |
| Domain | None | None | About $12–20/year |

Current cost: $0.

To move to a hosted test environment:

1. Create the accounts.
2. Put the keys in each environment's settings, never in git (see `web/.env.example`).
3. Point `DATABASE_URL` at the Supabase project.
4. Apply `db/migrations` only, never `db/local`.
5. Replace `lib/auth/service.ts` with Supabase Auth: email OTP, and TOTP MFA required for staff.
6. Move `lib/storage.ts` to a private bucket using `createSignedUrl`.
7. Run `npm run test:db` against that project.

## Directive 005: resources, notifications, operations and membership

### D19. Family resources live in the learning library

- Around the Table, On the Go, Coloring Sheets, Picky Eater Corner, Special Education activity support and Caregiver Video Training are `master_resources` rows with a `collection`.
  - Bianca and Alex publish them with the same tools as activities: create, edit, order, preview as a family, publish or unpublish, and archive.
  - A check constraint keeps each collection's kind and fields consistent.
- Try It Another Way (a shorter version, materials swaps, siblings) and related resources sit on library activities. Families see them inside the activity.
- A weekly plan can feature one Around the Table card and carry a Weekend Preview note. The preview also lists the next published week's themes and materials automatically.
- Try Again favorites belong to the adult, so they follow them across households.
- My Child's Highlights are a photo, a small win or a quote.
  - The audience is either "Bianca and Alex only" or "the child's circle".
  - Photos also need photo-storage consent.
  - Highlights can be brought into the author's own weekly check-in.
- Requests for activity help are private message threads with a topic, so they follow the message rules.
- **Sample content.** The seed's resources are marked `sample`, and every page labels them "Sample". Only an owner or admin can remove the label. Nothing written for testing is presented as founder-approved.
- Videos are links (https). A file link plays in the page; any other link opens the host's page. A transcript is always shown, and WebVTT captions are optional. No video hosting was added.

### D20. Notifications

- Database triggers write every notification, for:
  - plans published;
  - new messages;
  - forms assigned or sent back;
  - forms submitted, check-ins, inquiries, deletion requests and cancellations (for the team);
  - invitations to an existing account;
  - failed test payments;
  - support requests;
  - MFA recovery-code use.
- Tomorrow's activities and the Friday check-in nudge are generated when the person opens the portal (`refresh_my_reminders`). Once hosted, a scheduled job can call it for everyone.
- Repeat events update the existing notification instead of adding another.
- A notification is readable only while its reader still has access to the family or child it concerns.
- Preferences can be set per kind. Email is queued as **held** and never sent until approved (`lib/notifyEmail.ts`).

### D21. Founder Operations Center and technical administration

- `ops_center()` gives owners and admins counts and family names, never children's names:
  - enrollment pipeline;
  - memberships;
  - outstanding forms and feedback;
  - content;
  - staff and assignments;
  - personalized planning workload (with time logged per family);
  - support requests.
- Every section is labelled **Connected** (measured), **Entered by hand** (costs) or **Not connected** (hosting usage, until a read-only usage key is approved).
- `staff_members.technical` marks technical administrators:
  - They see health, usage and support requests.
  - They see no family unless an admin assigns them, and that assignment is recorded.
- No credential value is ever displayed.

### D22. Membership preparation (Stripe test mode)

- **States:**
  - trialing or active;
  - cancel at period end;
  - past due with a 7-day payment-recovery grace;
  - lapsed;
  - ended.
- **Entitlements:** a `family_resources` entitlement gates the resource collections ($29 and $99 in the seed; prices provisional). Records a family already has never depend on membership.
- **Billing history** is in `billing_events`. Only the account holder and the team can read it.
- **Webhook:** `/api/billing/webhook` verifies Stripe's signature without the SDK and refuses live keys and live events. The database refuses them again.
- **Testing:** staff can record test events by hand outside production.

See `docs/SUPABASE-INTEGRATION.md` for the hosted switch-over process and `docs/SECURITY-REVIEW-005.md` for this cycle's review.

## Directive 006: operational readiness (feature freeze)

### D23. Reliability, separation and launch guards

- **Private files are streamed by the app** after a row-level-security check on every request. No signed link leaves the server, and nothing is cached.
- **Unsent form files:** replaced ones are deleted on save, and abandoned ones are cleaned up daily (`cleanup_abandoned_form_files`).
- **Rate limits** trust a client address only through `VE_TRUSTED_PROXY`. An inquiry burst is flagged, not refused, below a hard ceiling of 300 an hour.
- **A database marked `production`** refuses sample content and `.invalid` accounts. `production_readiness()` feeds Health and support and `hosted:check`.
- **Family records stay whole:** library items in a family's published plans stay readable whatever their library status.
- **The admin menu is grouped:**
  - Families;
  - Learning content;
  - Business;
  - Technical;
  - You.
- **Operations** is the business view. **Health and support** is the technical view.
- **Content review** lists every sample item. **Help and tour** holds the optional founder tour, with progress kept in `staff_onboarding`.
- **Release and recovery:** `docs/RUNBOOK-DEPLOY.md`.
- **Launch status:** `docs/LAUNCH-CHECKLIST.md` and `docs/OPERATIONAL-READINESS-REPORT.md`.

## Website management

### D24. Founders edit the public website inside the admin portal

- **No separate CMS.** Sign-in, roles, authenticator checks, storage and the audit log already exist here. An outside CMS would add a second login, another place to secure and possibly a bill.
- **`lib/site/sections.ts` is the contract.** It lists every editable field. The editor draws its form from it and the server validates against it. Values are plain text, never HTML. Logo, colors, fonts, layout, links and the hand-shaped headline aren't in it, so they can't be changed.
- **`content/site.ts` is the starting wording.** A section shows it until it's first published, so a site with no database still works.
- **Drafts and history.** `site_sections` holds one draft and one published copy per section; `site_revisions` keeps every published version. Writes go only through `save_site_draft`, `publish_site_section` and `discard_site_draft`, which require an owner or admin (`is_staff_admin()`), refuse stale edits and write to the audit log.
- **Preview** uses Next's draft mode. The cookie alone shows nothing: `lib/site/content.ts` checks the signed-in session again on every request.
- **Prices** are refused at publish until every row in `membership_plans` is confirmed.
- **Photos** are framed to 4:5 in the browser, checked and stripped of metadata on the server, kept in the private bucket, and served by `/media/[id]` only while a published section uses them. Replaced photos are kept so earlier versions can be restored.
- **Public pages stay static.** Publishing refreshes them; a five-minute timer lets announcements expire.

## Children's data

No information about children is collected anywhere in this build. Before any form or portal stores family or child information, the following must be in place and reviewed: authentication, role-based access (per child, not only per family), encrypted storage, parental consent records (including photos), a privacy policy and retention rules, account deletion, backups and an admin audit log. A legal review of the consent and privacy terms is recommended because the platform will hold information about young children.

## Running it

```
cd village-explorers/web
npm install
npm run dev        # http://localhost:4500, local Postgres with fictional families
npm run test:db    # 75 database, authorization, billing and address tests
npm run db:reset   # fresh database; then start dev and run:
npm run test:e2e   # end-to-end workflow in headless Chrome (111 checks)
npm run hosted:rehearse  # the hosted path offline: migrations, seed, every DB test in hosted mode
```

Sign in with any fictional seed account, for example `morgan.fernhollow@test.invalid` (family) or `admin@test.villageexplorers.invalid` (team). Read the code at http://localhost:4500/dev/mail.

Nothing is deployed. No hosting or paid services have been set up.
