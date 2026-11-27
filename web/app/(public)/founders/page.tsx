import type { Metadata } from "next";
import { Founders, InquiryCta } from "@/components/home/sections";

export const metadata: Metadata = { title: "Meet the Founders" };

export default function FoundersPage() {
  return (
    <>
      <Founders asPage />
      <InquiryCta />
    </>
  );
}
