# Operational readiness report: Directive 006

**Summary:**
- Village Explorers is feature-frozen. This cycle made it more reliable, easier for the founders to run, and better protected.
- It runs locally and in an offline rehearsal of the hosted setup. It has **not** yet been validated against a real Supabase project, because none exists yet.
- It is **not ready for real families** until the launch blockers below are resolved.
- All records are fictional.

## What changed

### Security

| Item | Before | Now |
|---|---|---|
| Private file downloads | The app checked access, then redirected to a signed link valid for 60 seconds | The app checks access **on every request** and streams the file itself. No reusable link leaves the server, and responses are never cached (`no-store`). Withdrawing access or consent works on the very next request; an end-to-end check covers this by withdrawing photo consent. |
| Replaced draft files | Stayed in storage, invisible but undeleted | Deleted as soon as the draft is saved with a different file. |
| Abandoned draft files | No clean-up | Unsent files older than 2 days that no draft uses are removed. Run it from **Health and support → Clean up now**, or daily with `npm run hosted:cleanup-files`. Sent files are never touched. |
| Client address for rate limits | Trusted the first `X-Forwarded-For` entry, which anyone can forge | Trusted only through `VE_TRUSTED_PROXY` (`vercel`, or `hops:N` counted from the right). With no trusted proxy, per-address limits are skipped and the per-email and database-wide limits still apply. |
| Inquiry ceiling | Refused every inquiry above 40 an hour, which could turn real families away during a flood | Above 40 an hour, inquiries are **saved and flagged** with one alert per hour. Only above 300 an hour is an inquiry refused, and then the page says nothing was stored and to try later. |
| Archived library items | Archiving an activity hid it from plans already published to families (found by a new test) | Items in a family's published plans stay readable whatever their library status. |
| Production data guards | Relied on scripts refusing production | A database marked `production` refuses sample content and `.invalid` accounts. `hosted:check` fails if any exist. |

Also reviewed in this cycle, each with tests:
- **Account recovery** now signs the old account out everywhere.
- **Consent withdrawal** takes effect on the next file request.
- **Access revocation** continues to work as before.
- **Data deletion** now also removes the newer records: highlights, notifications, billing events, planning time and recovery cases.

### For the founders

- **Grouped admin menu:**
  - Families;
  - Learning content;
  - Business (Operations);
  - Technical (Health and support);
  - You.
- **Technical administration has its own page**, Health and support. It covers health, launch readiness, usage, file clean-up and support requests. Operations shows only the business.
- **Content review** lists every sample item in one place, each with Edit, Mark as ours or Archive. Archiving all remaining samples needs a confirmation.
- **Help and tour:**
  - an optional ten-step tour using fictional families, with progress saved per person;
  - everyday tasks, step by step;
  - "When to ask the developer".
- **Today** offers the tour and points to content waiting for review.
- **Plainer wording:**
  - "Master version" became "Main version";
  - errors say what happened and what to do next;
  - empty states say how to fill them.

### Hosted readiness

- `npm run hosted:validate` runs the readiness check, then every database test against the real project, and prints the manual steps left: the end-to-end run, MFA on a real phone, and a file-access check.
- `hosted:check` adds launch guards: no sample content, no fictional accounts, plans approved, owners present, and MFA for everyone.
- `docs/RUNBOOK-DEPLOY.md` covers:
  - the release checklist (local → dev → staging → production);
  - application deployment;
  - rollback, for code and for a migration;
  - backup and restore drills, including that storage objects are not in database backups;
  - incident basics.

## Test results (this release)

| Suite | Result |
|---|---|
| Database, authorization, billing and address tests (`npm run test:db`) | 75 of 75: the 64 from before, plus 11 new |
| End-to-end walkthrough (`npm run test:e2e`) | 128 of 128: the 111 from before (some updated because files are now streamed, not redirected, and because Operations was split), plus 17 new |
| Offline hosted rehearsal (`npm run hosted:rehearse`) | All steps pass, including 21 readiness checks |
| Typecheck | Clean |

**Changes to existing tests, with the reason for each:**
- The inquiry test now expects a burst to be **flagged, not refused**, and refusal only above 300 an hour.
- The file-download checks expect **200 from the app**, not a redirect. The three signed-link checks were replaced by checks that the app streams the file, never caches it, and can't be bypassed through raw storage.
- The Operations check now expects technical detail on the separate page.

## Security limitations still open

1. **Not validated against the real hosted project.** Supabase Auth, Storage, dashboard settings, network restrictions and email deliverability can only be confirmed with `hosted:validate` once the company's project exists.
2. **No independent penetration test** yet.
3. **A file already downloaded can't be taken back.** Consent wording should say so.
4. **Account recovery relies on people:** two admins must really verify the person another way.
5. **No storage backup copy yet.** Database backups don't include stored files; a weekly copy is documented but needs the hosting account.
6. **Rate limits per address need `VE_TRUSTED_PROXY` set correctly** in production (`vercel`). If it is missing, the per-email and database-wide limits still protect the system.
7. **Notification emails are held.** Sending needs approval, a provider and reviewed wording.

## Launch blockers

Details and owners are in `docs/LAUNCH-CHECKLIST.md`.

1. Privacy policy, children's data review and consent wording (**adviser**).
2. Terms of service and the data processing terms with each provider (**adviser and founders**).
3. Decision on data retention after an account closes (**founders and adviser**).
4. Membership names, prices and inclusions approved; refund policy (**founders**).
5. Company-owned accounts for Supabase (Pro for production), hosting, email and a domain. These are **paid, and need authorization**.
6. `hosted:validate` and the end-to-end run passing against development and staging, then a timed restore drill.
7. Bianca's and Alex's accounts created with the owner role and two-step sign-in.
8. All 26 sample items reviewed (`docs/CONTENT-INVENTORY.md`).
9. Screen reader accessibility audit, and an independent penetration test.
10. Monitoring (uptime and error alerts), and who answers technical help requests.

Live payments and real notification emails stay off until separately authorized.

## Founder testing environment

The developer runs:

```powershell
npm run founder:demo
```

This resets to fictional records and starts the app at http://localhost:4500.
- Sign-in codes appear at http://localhost:4500/dev/mail.
- Bianca and Alex then follow `docs/FOUNDER-ACCEPTANCE-TEST.md` (about 45 minutes) and `docs/FOUNDER-OPERATING-GUIDE.md`.
- Once the hosted development project exists, the same test runs there, and the founders no longer need the developer's computer.

## Actions that need developer help

- Starting, resetting or hosting the test environment.
- Creating a second admin account, for example to approve an account recovery in testing.
- Accepting an invitation as a new person (a second browser profile).
- Anything involving hosting, database, email, payment or domain accounts and their keys.
- Applying migrations, deploying, rolling back or restoring a backup.
- A team member who lost both their authenticator and their recovery codes.
- Switching on live payments or notification emails, after the founders approve.
