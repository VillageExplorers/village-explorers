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
    content/site.ts         all public copy in one reviewable file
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
| Family inquiry form | Interface and validation only. Submitting sends and stores nothing, and says so. Asks for age ranges only, never names. | A server action, a store for inquiries, spam protection, and a privacy notice reviewed for what is collected and how long it is kept. |
| Sign In | Entry page only. No username or password fields, so nobody is invited to type real credentials. | An authentication provider, sessions, account recovery and role assignment. |
| Family portal, admin portal | Route placeholders that render no data and list the planned sections. Marked noindex. | Authentication, role-based access checks in middleware and in each layout, a database, and the privacy and consent work below. |
| Memberships | What every membership includes. No plan names, prices or checkout. | Bianca and Alex to confirm plans and prices; a payment provider in test mode first. |
| Founder photos | Bios are Bianca's and Alex's own words from the original mockup. Photos are labelled placeholders. | Authentic photographs. |
| Further sample activities | One activity with three age versions. | Activities written and approved for the learning library. |
| Search indexing | The whole site is `noindex` while in development. | Remove the robots setting in `app/layout.tsx` at launch. |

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

Local development needs none of these: `lib/db/local.ts` runs real Postgres in-process (PGlite) with a local-only auth shim in `db/local/`, which must never be applied to a hosted database.

## Children's data

No information about children is collected anywhere in this build. Before any form or portal stores family or child information, the following must be in place and reviewed: authentication, role-based access (per child, not only per family), encrypted storage, parental consent records (including photos), a privacy policy and retention rules, account deletion, backups and an admin audit log. A legal review of the consent and privacy terms is recommended because the platform will hold information about young children.

## Running it

```
cd village-explorers/web
npm install
npm run dev        # http://localhost:4500
npm run build      # production build and type check
```

Nothing is deployed. No hosting or paid services have been set up.
