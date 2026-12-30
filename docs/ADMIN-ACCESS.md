# Getting into the admin portal

Everyone signs in at the same **Sign In** page. After sign-in, each person goes to the portal their own permissions open. There are no passwords, shared or otherwise.

## Who has what

| Person | Access | Lands on | Can | Can't |
|---|---|---|---|---|
| Bianca, Alex | Owner | Today | Everything in the admin portal, plus **Team access** | Change their own access (the other owner does) |
| Jet | Technical administrator | Health and support | Platform health, launch readiness, file clean-up, technical help requests, help and account pages | See family records or business figures, or change team access |
| Families and caregivers | None | Family portal | Their own children's pages | Open any admin page ("not found") |

- Nobody's role opens a family's records by itself. That needs an assignment to the family, with a recorded reason.
- Every team account must use two-step sign-in. Until it is set up, no admin page opens.
- Team sessions end after 2 hours without activity and after 12 hours in total.

## 1. Private preview (available now, fictional records only)

**In the browser, with GitHub Codespaces.** Nothing to install, and no keys.

1. Open the repository on GitHub and choose the branch to preview.
2. **Code → Codespaces → Create codespace.** Wait for the setup to finish.
3. In the terminal at the bottom, run `cd web && npm run founder:demo`.
4. Open the address it offers for port 4500. It opens only for the GitHub account that created it. Leave the port **Private**.
5. When finished, stop the codespace from the same Code menu.

**On your own computer.** With Node 22 installed, run `npm ci` and then `npm run founder:demo` in `web/`, and open http://localhost:4500.

`founder:demo` starts from fresh fictional records every time, so authenticators are set up again too. To keep what you did, start it with `npm run dev` instead.

### Sign in

1. Choose **Sign In** and enter one of these addresses:
   - `bianca@test.villageexplorers.invalid` (owner)
   - `alex@test.villageexplorers.invalid` (owner)
   - `jet@test.villageexplorers.invalid` (technical administrator)
2. Open `/dev/mail` in another tab. This is the preview's test mailbox. Copy the 6-digit code.
3. Enter the code. The first time, scan the QR code with an authenticator app on your phone and type the code it shows.
4. Save the 8 recovery codes, then continue.

The preview owners start with no families. Open **Families** and choose **Assign me** on Fernhollow, with a short reason. To start with families already assigned, use `admin@test.villageexplorers.invalid`.

## 2. The live site (village-explorers.vercel.app)

Real logins for Bianca, Alex and Jet, on the `ve-dev` database, with fictional family records only. Do these in order.

1. **Merge** the admin portal code into `phase-1-public-site`. Nothing changes for visitors, and sign-in stays off until step 5.
2. **Set up the database** (Bianca). If Supabase shows `ve-dev` as paused, resume it first.
   - In GitHub, add these secrets to the repository's `ve-dev` environment: `VE_DEV_DATABASE_URL`, `VE_DEV_SERVICE_ROLE_KEY`, `VE_TEAM_OWNERS` (`Name <email>; Name <email>` for Bianca and Alex) and `VE_TEAM_TECHNICAL` (`Name <email>` for Jet).
   - In the Actions tab, run **ve-dev setup and checks** with "Use workflow from" set to `phase-1-public-site` and the action `first-setup`. It creates the tables, the fictional records and the three real accounts, then runs every security check. It must finish green.
   - In Supabase, under Authentication → Sign In / Providers, turn off new sign-ups and set the email code length to 6.
3. **Set up email.** In Resend, add a domain Village Explorers owns, add the DNS records it shows, wait for "Verified", and create an API key with sending access.
4. **Add the settings in Vercel** (project → Settings → Environment Variables, **Production** only):

   | Name | Value |
   |---|---|
   | `VE_ENVIRONMENT` | `development` |
   | `DATABASE_URL` | The same address as `VE_DEV_DATABASE_URL`, with port `6543` instead of `5432` |
   | `SUPABASE_URL` | `https://fhvhfbfzlynxfjnenlen.supabase.co` |
   | `SUPABASE_SERVICE_ROLE_KEY` | The same as `VE_DEV_SERVICE_ROLE_KEY` |
   | `VE_AUTH_SECRET` | 64 random letters and numbers from a password manager. Keep it: changing it signs everyone out and resets their authenticators |
   | `VE_APP_ORIGIN` | `https://village-explorers.vercel.app` |
   | `VE_EMAIL_MODE` | `resend` |
   | `RESEND_API_KEY` | From step 3 |
   | `VE_EMAIL_FROM` | `Village Explorers <hello@your-domain>` |
   | `VE_TRUSTED_PROXY` | `vercel` |

   Leave `VE_INQUIRIES` unset. The public sign-up form then says sign-ups aren't open, and stores nothing.
5. **Redeploy** in Vercel. Sign-in is now live. Each person signs in with their own email and sets up an authenticator within 7 days of step 2.

Real email addresses and keys belong only in GitHub's and Vercel's settings, never in this public repository.

Things to know:
- Supabase pauses a free project after about a week with little activity. Sign-in then stops until an owner resumes it in the dashboard.
- Moving to real families needs a separate production project and the review in `SUPABASE-INTEGRATION.md`, section 11.

## If someone is locked out

- **Lost phone:** on the two-step screen choose **Use a recovery code**.
- **Lost phone and recovery codes:** an owner opens **Team access → Change access → Reset two-step sign-in**, after checking with the person directly.
- **Someone leaves:** an owner chooses **Remove access**. It takes effect on their next click.
- **"Your team access isn't active":** the account was removed, or wasn't set up within 7 days. An owner chooses **Restore access**.
