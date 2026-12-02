# GitHub: where the code lives

- **Repository:** https://github.com/VillageExplorers/village-explorers (private)
- **Organization:** `VillageExplorers`, Free plan, independent of ASTRŒ GROUP.
- **Set up:** 2 December 2026.

## Who has access

| Account | Role | Notes |
|---|---|---|
| `BiancaAlex2026` | Organization owner | Created the organization. Its contact email gets GitHub's security and billing notices |
| `JetViZion` | Admin on this repository (outside collaborator) | Technical administrator: pushes code, manages repository settings. Can't change organization ownership or billing |

## Branches

| Branch | What it is |
|---|---|
| `main` | Default branch. Holds the approved design references only (the starting point) |
| `phase-1-public-site` | All development to date: public site, portals, admin, database, docs and tests |

Development is **not** merged into `main` yet. That happens only when Bianca and Alex decide.

## Branch protection

The Free plan doesn't enforce branch rules or rulesets on private repositories (GitHub Team, a paid plan, is needed). Until then the working rules are:
- no force-pushes and no deleting branches;
- nothing merges into `main` without the founders' go-ahead;
- every change runs the typecheck, the database tests and the end-to-end checks before it's pushed.

## Inviting Bianca and Alex as owners

Each of them needs their **own** GitHub account (free), so actions are traceable to a person. Then, signed in as `BiancaAlex2026`:

1. Go to https://github.com/orgs/VillageExplorers/people and choose **Invite member**.
2. Enter Bianca's GitHub username or email, choose the role **Owner**, and send the invitation.
3. Repeat for Alex.
4. Each of them accepts the email invitation (or at https://github.com/VillageExplorers).
5. Check https://github.com/orgs/VillageExplorers/people: both show as **Owner**.

Recommended once everyone has two-factor sign-in turned on:
- Organization **Settings → Authentication security → Require two-factor authentication**. Anyone without it is removed, so check first.
- Optionally invite `JetViZion` into the organization as a **Member** (not Owner) and keep its repository role at Admin.

## Working with the repository

```powershell
git clone https://github.com/VillageExplorers/village-explorers.git
```

```powershell
cd village-explorers/web; git checkout phase-1-public-site; npm ci; npm run build
```

Secrets never go into the repository: `.env*` files (except `.env.example`) and the local database (`web/.data/`) are ignored by git. Hosted credentials belong in the hosting provider's encrypted settings (see `SUPABASE-INTEGRATION.md`).
