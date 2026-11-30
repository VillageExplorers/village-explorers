# Launch checklist

Nothing on this list is a claim of legal compliance.
- Items marked **Review** need a qualified adviser (privacy, consumer or children's law) and Bianca's and Alex's decision.
- The software can support a decision; it can't make one.
- Status as of this release: **not ready to launch.**

**Owner key:**
- **Founders** = Bianca and Alex.
- **Dev** = technical administrator.
- **Adviser** = legal or privacy professional.

## 1. Privacy and consent

| Item | Owner | Status |
|---|---|---|
| Privacy policy written and published (what is collected, why, who sees it, how long it's kept, how to ask for a copy or deletion) | Founders + Adviser | Not started |
| Children's data review: what applies to an online service holding information about young children, in the places families live | Adviser | Not started |
| Consent wording for data processing, photo storage and photo sharing with caregivers. The portal records each decision with a policy version (currently `draft-0.1`) | Founders + Adviser | Draft wording only |
| Note that a downloaded file can't be taken back after consent is withdrawn | Founders + Adviser | Not started |
| Decide who may hold an account (parents, guardians, approved caregivers) and how identity is confirmed for account recovery | Founders | Process built; decision pending |

## 2. Service agreements

| Item | Owner | Status |
|---|---|---|
| Terms of service for families | Founders + Adviser | Not started |
| Nanny–family agreement help: what the company offers and doesn't (from the mockup) | Founders | Not started |
| Data processing terms with Supabase, Vercel, Resend and Stripe, accepted by the company account | Founders | Not started (accounts not created) |
| Team confidentiality agreement for anyone given a staff account | Founders + Adviser | Not started |

## 3. Membership approval

| Item | Owner | Status |
|---|---|---|
| Approve names, prices ($9 / $29 / $99 are proposals) and what each includes | Founders | Pending |
| Approve the no-guarantee statement shown with pricing and cancellation | Founders + Adviser | Draft from the mockup |
| Decide on trial periods | Founders | Pending |
| Switch on live payments (separate written go-ahead; Stripe account owned by the company) | Founders, then Dev | **Not authorized** |

## 4. Cancellation procedures

| Item | Owner | Status |
|---|---|---|
| Family cancels from their Account page; renewal stops; access to the end of the period | Dev | Built, test mode |
| What happens to a cancelled family's records, and for how long (see Data retention) | Founders + Adviser | Pending |
| Refund policy | Founders | Pending |

## 5. Data retention

| Item | Owner | Status |
|---|---|---|
| How long records are kept after an account closes; when backups age out | Founders + Adviser | **Pending (blocker)** |
| Family deletion: 30-day grace, then purge, keeping a record without details | Dev | Built and tested |
| Audit history retention | Founders + Adviser | Pending |

## 6. Backup and recovery

| Item | Owner | Status |
|---|---|---|
| Supabase Pro for production (daily backups, 7 days) | Founders approve, Dev sets up | **Not authorized** |
| Decision on point-in-time recovery | Founders | Pending |
| Weekly copy of stored files to a second owner-controlled location | Dev | Documented, not set up |
| Restore drill done and timed (RUNBOOK-DEPLOY.md) | Dev | Not done (no hosted project) |

## 7. Transactional email

| Item | Owner | Status |
|---|---|---|
| Sending service account (Resend) owned by the company | Founders | Not created |
| Sender domain verified (SPF, DKIM, DMARC records) | Dev | Not done (no domain) |
| Wording of sign-in, invitation and message emails reviewed | Founders | Draft |
| Notification emails switched on (they are held today) | Founders approve, Dev | **Not authorized** |

## 8. Domain configuration

| Item | Owner | Status |
|---|---|---|
| Domain bought in the company's name | Founders | Not started |
| DNS for the site and email, HTTPS on | Dev | Not started |
| `VE_APP_ORIGIN` and Supabase redirect URLs set to the real address | Dev | Not started |

## 9. Accessibility

| Item | Owner | Status |
|---|---|---|
| Keyboard use, visible focus, labelled controls, reduced motion, colour contrast on brand colours | Dev | Built in; spot-checked |
| Full audit with a screen reader (VoiceOver on iPhone, NVDA on Windows) on the family portal's main tasks | Dev or outside tester | Not done |
| Accessibility statement and a way to report a problem | Founders | Not started |

## 10. Security testing

| Item | Owner | Status |
|---|---|---|
| Database rules, functions and grants tested (`npm run test:db`, 75 tests) | Dev | Passing locally and in the offline rehearsal |
| End-to-end walkthrough (`npm run test:e2e`) | Dev | Passing locally |
| The same checks against the real hosted project (`npm run hosted:validate`) | Dev | **Not done (no project)** |
| Supabase dashboard settings: sign-ups off, password sign-in off, redirect URLs, network restrictions, SSL enforced | Dev | Not done |
| Independent penetration test before real families join | Founders commission | Not started |
| Known limitations accepted (OPERATIONAL-READINESS-REPORT.md) | Founders | Pending |

## 11. Monitoring and technical support

| Item | Owner | Status |
|---|---|---|
| Health and support page; technical help requests from families | Dev | Built |
| Uptime monitor on the site and an error alert to the technical administrator | Dev | Not set up (needs the hosting account) |
| Who answers technical help requests, and how fast | Founders | Pending |
| Every team account has two-step sign-in; Bianca and Alex have the owner role | Founders | Pending (accounts not created) |

## 12. Content

| Item | Owner | Status |
|---|---|---|
| Every sample item approved, replaced or archived (Content review) | Founders | 27 sample items waiting |
| Production refuses sample content and fictional accounts | Dev | Built and tested |
