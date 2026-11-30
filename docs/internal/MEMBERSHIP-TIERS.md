# Membership tiers: proposed, not confirmed

**Internal only. Do not publish on the website until Bianca and Alex confirm.**

Source: original Village Explorers Website Mockup, "Membership Prices to Test".

| Price | What the mockup says it includes |
|---|---|
| $9 / month | Portal access for communication and documentation. |
| $29 / month | Portal access plus age-based weekly activities, printables, On the Go, and Around the Table. |
| $99 / month to start | Personalized planning for one child, caregiver feedback review, and a monthly plan update. Track the time involved. One subscription can cover approved caregivers across two homes. |

The mockup also asks for month-to-month memberships with a no-guarantee statement shown beside pricing and at signup, and a Cancel Membership option in the family portal.

## In the software

- `membership_plans` rows `tier_9`, `tier_29`, `tier_99` exist in the fictional seed with `confirmed = false` and names like "Proposed tier ($9)".
- Entitlement numbers in the seed (`max_children`, `max_caregivers`, and so on) are **test placeholders**, not decisions. The $99 tier's "one child" and "two homes" rules still need to be expressed as entitlements once confirmed.
- The public site shows no prices.

## Entitlements and billing (prepared, test mode only)

- `family_resources`: false for $9, true for $29 and $99 (test placeholders). It gates Around the Table, On the Go, Coloring Sheets, Picky Eater Corner, Special Education resources and Video Training.
- Plans published to a child, forms, documents and messages never depend on membership.
- Cancel Membership in the family portal stops renewal. Access continues to the end of the period, and the mockup's no-guarantee statement is shown beside it.
- A failed payment starts a 7-day grace. After that, family resources pause until the payment is recovered.
- No live payments: live keys and events are refused in code and in the database.

## Still to decide

- Plan names.
- Children and caregivers allowed per tier.
- Whether $29 includes any personalization.
- Trial period, if any.
