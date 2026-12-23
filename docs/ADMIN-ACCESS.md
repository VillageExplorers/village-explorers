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

## 2. Hosted development site (`ve-dev`)

Not switched on yet. In order:

1. **Bianca** adds the two Supabase keys to the repository's `ve-dev` environment and runs **ve-dev setup and checks** with `first-setup` (Actions tab).
2. The checks must all pass. This is the hosted security validation. Only fictional records are loaded.
3. **Bianca** adds two more secrets to the same environment, then runs the action with `first-owners`, choosing the branch that contains this file under "Use workflow from":
   - `VE_TEAM_OWNERS`: `Name <email>; Name <email>` for Bianca and Alex
   - `VE_TEAM_TECHNICAL`: `Name <email>` for Jet
   It works once. After that, owners add people under **Team access**.
4. The Vercel project gets the server settings in `web/.env.example`, with `VE_ENVIRONMENT=development`, `VE_TRUSTED_PROXY=vercel` and `VE_EMAIL_MODE=resend`. Real sign-in codes need a Resend account and a verified sending domain. The test mailbox never opens on a deployed site.
5. Each person signs in with their own email and sets up an authenticator within 7 days.

Real email addresses belong only in those secrets, never in this public repository.

## If someone is locked out

- **Lost phone:** on the two-step screen choose **Use a recovery code**.
- **Lost phone and recovery codes:** an owner opens **Team access → Change access → Reset two-step sign-in**, after checking with the person directly.
- **Someone leaves:** an owner chooses **Remove access**. It takes effect on their next click.
- **"Your team access isn't active":** the account was removed, or wasn't set up within 7 days. An owner chooses **Restore access**.
