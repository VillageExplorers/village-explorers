import type { Metadata } from "next";
import { HowItWorks, Philosophy, InquiryCta } from "@/components/home/sections";

export const metadata: Metadata = { title: "How It Works" };

export default function HowItWorksPage() {
  return (
    <>
      <HowItWorks asPage />
      <Philosophy />
      <InquiryCta />
    </>
  );
}
