"use server";

import { redirect } from "next/navigation";
import { ensureTeamAccount } from "@/lib/auth/service";
import { requireOwner } from "@/lib/auth/session";
import { serviceDb } from "@/lib/db/server";
import { sendEmail } from "@/lib/email";
import { friendly } from "@/lib/lesson";
import { appOrigin } from "@/lib/server/env";
import { runStaff, uuid, withMsg } from "@/lib/server/run";

const PAGE = "/admin/team";

/* Owners only. requireOwner() checks here; the database functions check is_owner() again. */
export async function addTeammateAction(fd: FormData) {
  await requireOwner();
  let email: string;
  try {
    email = await ensureTeamAccount(String(fd.get("email") ?? ""));
  } catch (e) {
    redirect(withMsg(PAGE, "error", friendly(e)));
  }
  await runStaff(PAGE, "Added. They have 7 days to sign in and set up two-step sign-in.", async (q) => {
    await q.query("select add_team_member($1, $2, $3)", [email, String(fd.get("name") ?? ""), String(fd.get("access") ?? "")]);
  }, async (s) => {
    await sendEmail(await serviceDb(), {
      to: email,
      subject: "You've been added to the Village Explorers team",
      body: [
        `${s.displayName ?? "An owner"} added you to the Village Explorers team.`,
        "",
        `Sign in with this email address: ${appOrigin()}/sign-in`,
        "",
        "There is no password. We email you a code, then you set up an authenticator app on your phone.",
        "Please do this within 7 days. If you weren't expecting this, you can ignore it.",
      ].join("\n"),
    });
  });
}

export async function changeAccessAction(fd: FormData) {
  await requireOwner();
  await runStaff(PAGE, "Access changed. They'll need to sign in again.", async (q) => {
    await q.query("select set_team_access($1, $2)", [uuid(fd.get("user_id")), String(fd.get("access") ?? "")]);
  });
}

export async function setActiveAction(fd: FormData) {
  await requireOwner();
  const active = fd.get("active") === "1";
  await runStaff(PAGE, active ? "Access restored." : "Access removed. They were signed out everywhere.", async (q) => {
    if (!active && fd.get("confirm") !== "on") throw new Error("Tick the box to confirm removing this person's access.");
    await q.query("select set_team_active($1, $2)", [uuid(fd.get("user_id")), active]);
  });
}

export async function resetMfaAction(fd: FormData) {
  await requireOwner();
  await runStaff(PAGE, "Two-step sign-in reset. They set up a new authenticator the next time they sign in.", async (q) => {
    if (fd.get("confirm") !== "on") throw new Error("Tick the box to confirm you've checked with this person directly.");
    await q.query("select reset_team_mfa($1)", [uuid(fd.get("user_id"))]);
  });
}
