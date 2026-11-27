import type { Metadata } from "next";
import { Philosophy, HowItWorks, InquiryCta } from "@/components/home/sections";

export const metadata: Metadata = { title: "Learn" };

export default function LearnPage() {
  return (
    <>
      <Philosophy asPage />
      <HowItWorks />
      <InquiryCta />
    </>
  );
}
