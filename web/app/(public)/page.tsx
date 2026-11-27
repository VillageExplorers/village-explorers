import { Hero, Philosophy, HowItWorks, Founders, MembershipPreview, Faq, InquiryCta } from "@/components/home/sections";
import { SampleActivity } from "@/components/home/SampleActivity";

// Ground rhythm: parchment, sage, parchment, sage, clay, parchment, sage, forest. No two neighbours share a ground.
export default function HomePage() {
  return (
    <>
      <Hero />
      <Philosophy />
      <HowItWorks />
      <SampleActivity ground="sage" />
      <Founders />
      <MembershipPreview />
      <Faq limit={4} />
      <InquiryCta />
    </>
  );
}
