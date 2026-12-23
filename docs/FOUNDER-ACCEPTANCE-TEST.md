# Founder acceptance test

Bianca and Alex can complete this on their own once the developer has started the test environment. It takes about 45 minutes.
- Everything here is **fictional**: no real family sees or receives anything.
- Tick each box. Write down anything that surprised you or didn't match the **Expected** line, and send the list to the developer.

## Before you start (developer)

- **Local test environment:** run `npm run founder:demo` in `village-explorers/web` and open http://localhost:4500. This starts fresh with only fictional records.
- **Sign-in codes:** they appear in the test mailbox at http://localhost:4500/dev/mail, not in real email.
- **When the hosted development project exists,** use its address instead. The codes then arrive through Supabase in the test mailbox the developer gives you.
- **Developer help needed:**
  - starting the environment;
  - resetting it afterwards (`npm run db:reset`);
  - anything marked 🔧 below.

## Accounts (fictional)

| Who | Email | Use for |
|---|---|---|
| Bianca, owner | `bianca@test.villageexplorers.invalid` | Bianca's own preview account |
| Alex, owner | `alex@test.villageexplorers.invalid` | Alex's own preview account |
| Team admin | `admin@test.villageexplorers.invalid` | An admin already assigned to the Fernhollow family; use this one for the steps below |
| Jet, technical | `jet@test.villageexplorers.invalid` | The technical side only |
| Parent | `morgan.fernhollow@test.invalid` | Seeing the family side |
| Nanny | `sam.nanny@test.invalid` | Seeing a caregiver's limited view |
| Another family | `dana.brookside@test.invalid` | Checking families can't see each other |

The first team sign-in asks you to set up two-step sign-in with an authenticator app on your phone (Google Authenticator, Microsoft Authenticator or 1Password). Keep the recovery codes it shows.

## A. Signing in

- [ ] A1. Go to Sign in, enter the team admin email, and read the code in the test mailbox.
  **Expected:** the code works once, and you're asked to set up an authenticator.
- [ ] A2. Scan the QR code, enter the 6-digit code, and save the recovery codes.
  **Expected:** you reach **Today**.
- [ ] A3. On Today, choose **Take the tour** and follow all ten steps, ticking each one off.
  **Expected:** each **Open** button lands on the page the step describes.

## B. Working with a family

- [ ] B1. Families → **Fernhollow family**.
  **Expected:** Juniper, Wren and Bramble, each with their own parents and caregivers. Jordan is only Bramble's parent.
- [ ] B2. Open Juniper's week, change this week's Around the Table card, and **Save**.
  **Expected:** a green confirmation.
- [ ] B3. Forms → **Send form** "Allergies and care notes" to Juniper.
  **Expected:** it appears under the family's forms as waiting.
- [ ] B4. Messages: open "Juniper and the floor map" and reply.
  **Expected:** the list of who can read it shows Morgan, Riley, Sam and the team, and not Grandma Ada.
- [ ] B5. Caregiver feedback: reply to Sam's note and mark it reviewed.

## C. Seeing it as the family

Sign out, then sign in as Morgan.

- [ ] C1. The bell shows your form and your reply.
  **Expected:** opening a notification goes to the right page.
- [ ] C2. Fill in the form, **Save draft**, then **Send to the team**.
  **Expected:** "Draft saved", then "Form sent".
- [ ] C3. Table → **Pick a Topic**, then **Play a Quick Game**, then **Shuffle**.
  **Expected:** big, readable cards, each labelled Sample.
- [ ] C4. More → Picky Eater Corner → the yogurt bowl → **Save to Try Again**.
  **Expected:** it appears in More → Try Again.
- [ ] C5. Account → Membership.
  **Expected:** "$29 a month", "Test mode: no real payments", a **Cancel membership** option with the no-guarantee statement, and billing history.

Sign out, then sign in as Sam (the nanny).

- [ ] C6. **Expected:** Sam sees only Juniper. There is no Bramble, Wren's plan or billing.
- [ ] C7. Juniper → Highlights → add a small win, set to **Bianca and Alex only**.
  **Expected:** saved.

Sign out, then sign in as Morgan again.

- [ ] C8. Juniper → Highlights.
  **Expected:** Morgan does **not** see Sam's "Bianca and Alex only" win.

Sign out, then sign in as Dana.

- [ ] C9. **Expected:** Dana sees only Otis. Table says family resources aren't part of the $9 membership.

## D. Your content

Sign in as the team admin.

- [ ] D1. Content review.
  **Expected:** about 27 sample items, each with Edit, Mark as ours and Archive.
- [ ] D2. Edit one Around the Table card into your own words, save, then **Mark as ours**.
  **Expected:** the Sample label disappears for families.
- [ ] D3. Family resources → On the Go → **New**. Write an idea, **Save as draft**, **Preview as a family**, then **Publish**.
  **Expected:** Morgan sees it; before publishing, Morgan didn't.
- [ ] D4. Archive one sample from Content review.
  **Expected:** families no longer see it.

## E. Enrollment

- [ ] E1. Open the public site → Family inquiry, fill it in (fictional name, an `@test.invalid` email), wait a few seconds, and send it.
- [ ] E2. Inquiries → the new inquiry → **Approve enrollment** → **Create family and invite**.
  **Expected:** an invitation email in the test mailbox. 🔧 Accepting it needs a second browser window.

## F. The business and the technical side

- [ ] F1. Operations.
  **Expected:** the enrollment pipeline, memberships, what's waiting, content counts, the team, planning time and costs. Each number says Connected, Entered by hand or Not connected. No children's names.
- [ ] F2. Health and support.
  **Expected:** a health list, Launch readiness (sample items waiting, plans not yet approved), and technical help requests.
- [ ] F3. Families → Fernhollow → Account recovery → open one for Riley.
  **Expected:** you can't approve your own; it waits for a different admin. A second admin or owner who is assigned to the family can approve it. Cancel it.

## G. Sign off

- [ ] Every box above is ticked, or the problem is written down.
- [ ] We understand that payments, notification emails and hosting are not switched on, and that prices are proposals.

Signed (Bianca): ______________ Date: ______

Signed (Alex): ______________ Date: ______

## What needs the developer

- Starting, resetting and stopping the test environment.
- A second browser profile to accept invitations as a new person.
- Anything involving hosting, email, payment or domain accounts.
