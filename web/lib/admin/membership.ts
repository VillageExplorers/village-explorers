/* One reading of a membership for every admin page: what the status means today. */
export type MembershipState = "active" | "trialing" | "ending" | "grace" | "lapsed" | "canceled" | "none";

export const MEMBERSHIP_STATE: Record<MembershipState, { label: string; tag: string; help: string }> = {
  active: { label: "Active", tag: " ve-tag--forest", help: "Paid up and renewing" },
  trialing: { label: "Trial", tag: "", help: "Trying it out, not yet billed" },
  ending: { label: "Ending", tag: " ve-tag--draft", help: "Renewal stopped; access runs to the end of the period" },
  grace: { label: "Payment overdue", tag: " ve-tag--clay", help: "A payment failed; seven days to fix it before resources pause" },
  lapsed: { label: "Lapsed", tag: " ve-tag--clay", help: "Resources paused; the family's records are kept" },
  canceled: { label: "Ended", tag: " ve-tag--draft", help: "No membership now; the family's records are kept" },
  none: { label: "No membership", tag: " ve-tag--draft", help: "Not set up yet" },
};

/** Mirrors ops_center() in the database, so the counts agree with Operations. */
export const MEMBERSHIP_STATE_SQL = `case
  when m.family_id is null then 'none'
  when m.status = 'past_due' and m.grace_until > now() then 'grace'
  when m.status = 'past_due' then 'lapsed'
  when m.status = 'canceled' then 'canceled'
  when m.cancel_at_period_end then 'ending'
  else m.status::text end`;
