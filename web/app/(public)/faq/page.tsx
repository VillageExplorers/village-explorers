import type { Metadata } from "next";
import { Faq, InquiryCta } from "@/components/home/sections";

export const metadata: Metadata = { title: "FAQ" };

export default function FaqPage() {
  return (
    <>
      <Faq asPage />
      <InquiryCta />
    </>
  );
}
