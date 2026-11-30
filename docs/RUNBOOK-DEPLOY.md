# Runbook: migrations, deployment, rollback and recovery

For whoever runs releases.
- Every step is a command or a dashboard click.
- Paid plans, live payments and real notification email are **not** switched on by any step here. Each needs Bianca's and Alex's written go-ahead.

The setup itself is in `SUPABASE-INTEGRATION.md`.

## Principles

- **Same migrations everywhere.**
  - Local, `ve-dev`, `ve-staging` and `ve-prod` run the same `db/migrations/*.sql` files, in order.
  - Local and the rehearsal start from an empty database. Hosted projects move forward one file at a time.
- **Forward only.**
  - An applied migration is never edited; `hosted:migrate` refuses if its checksum changed.
  - A mistake is corrected by a new migration.
- **Every migration is reversible by restore.** Before a production migration, take a backup you have tested restoring.
- **Staging first.** Each release goes `ve-dev` → `ve-staging` → `ve-prod`, with the same checks at each step.
- **No data scripts against production** except migrations. The fictional seed and the database tests refuse production.

## Release checklist

**1. Locally:**

```powershell
npm run typecheck
```

```powershell
npm run test:db
```

```powershell
npm run hosted:rehearse
```

```powershell
npm run db:reset
```

Then start the app with `npm run dev`, and in another terminal run:

```powershell
npm run test:e2e
```

All must pass. Record the counts in the release note.

**2. Development project (`ve-dev`).** `.env.hosted` points at it.

```powershell
npm run hosted:migrate -- --dry-run
```

```powershell
npm run hosted:migrate
```

```powershell
npm run hosted:validate
```

Then follow the manual steps it prints: the end-to-end run against `dev:hosted`, plus MFA on a real phone.

**3. Staging project (`ve-staging`).** Repeat step 2.

**4. Production project (`ve-prod`)**, only after the launch checklist is signed off:
1. Take a manual backup (Supabase dashboard → Database → Backups → *Create backup*, Pro plan) and note its time.
2. `npm run hosted:migrate -- --dry-run`, and read the list of files it will apply.
3. Run `npm run hosted:migrate`.
4. Run `npm run hosted:check`. It must show no FAIL, including "No sample content in production" and "No fictional accounts in production".
5. Deploy the application build (section "Application deployment").
6. Smoke test: sign in as a staff member with MFA, open Health and support, and open one family document.

**5. Write the release note**, covering:
- the date;
- the git commit;
- which migrations ran;
- the backup time;
- the check results;
- who approved.

## Application deployment

- The intended host is Vercel Pro. The free Hobby plan doesn't allow commercial use, so it is not created until approved.
- A release is a git commit; the host keeps every previous deployment.
- **Environment settings** are set in the host's encrypted settings, one set per environment, never committed. See `web/.env.example`. Required in production:
  - `VE_TRUSTED_PROXY=vercel`
  - `VE_EMAIL_MODE=resend`
- **Scheduled jobs** (Vercel Cron, or any scheduler that can run a Node script with the same settings):
  - **Daily:** `npm run hosted:cleanup-files`, which removes unsent form files older than two days.
  - **Hourly:** reminders. When email is approved, a job also calls `refresh_my_reminders()` per user; today, reminders are made when people open the portal.

## Rollback

### The application (code only, no database change)

- Promote the previous deployment in the host's dashboard. On Vercel: Deployments → previous → *Promote to Production*. It takes seconds.
- This is safe only while the previous code works with the current database.

### A migration

Migrations in this project add tables, columns, functions and policies, and replace functions. Choose the smallest fix that works:

| Situation | Action |
|---|---|
| A function or policy behaves wrongly | Write a new migration that restores the previous definition. The previous version is in the earlier migration file. Apply it through staging first. |
| A new column or table is causing trouble | Leave it; old code ignores it. Fix forward. |
| Data was damaged | Restore (next section). |

There are no down-migration scripts. Restoring tested backups is the recovery path, and every migration's header comment says what it changes.

## Backup and recovery

**Plan:**
- Supabase Pro takes a daily backup kept for 7 days.
- Point-in-time recovery is an optional add-on; decide on it before launch.
- Development and staging hold only fictional data, which `hosted:seed` rebuilds.

**Restore drill.** Do it before launch, then every quarter, into a new project, never over production:
1. Supabase dashboard → the production project → Database → Backups → restore into a **new** project.
2. Point a local `.env.hosted` at the restored project with `VE_ENVIRONMENT=staging`, after updating its marker row in `ve_ops.environment` to `staging`.
3. Run `npm run hosted:check` and `npm run test:db:hosted`.
4. Open five documents through `npm run dev:hosted`.
5. Record how long it took from start to finish. That is your realistic recovery time.

**Storage objects are not inside database backups.**
- Copy the `family-files` bucket weekly to a second location the owners control (`supabase storage cp` / rclone with a read-only key).
- Keep it for as long as the retention policy says.

**After a restore:**
- Sessions issued after the backup time are gone, so people sign in again.
- Families' changes since the backup are lost. Tell affected families what to re-enter.

## Incident basics

1. Note the time and what is happening. Screenshots go in a private place, not in chat.
2. If family data may be exposed:
   - end the affected staff sessions (Account → *Sign out on every device* for that person, or deactivate their staff record);
   - rotate `VE_AUTH_SECRET`, which signs everyone out;
   - rotate the Supabase service-role key.
3. Tell Bianca and Alex the same day.
4. Notification duties to families or regulators depend on the privacy review. Ask the legal adviser; don't guess.
