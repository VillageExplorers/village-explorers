import type { Metadata } from "next";
import { MembershipPreview, Faq, InquiryCta } from "@/components/home/sections";

export const metadata: Metadata = { title: "Memberships" };

export default function MembershipsPage() {
  return (
    <>
      <MembershipPreview asPage />
      <Faq />
      <InquiryCta />
    </>
  );
}
