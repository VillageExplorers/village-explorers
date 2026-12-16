import { Hero, Philosophy, HowItWorks, Founders, MembershipPreview, Faq, InquiryCta } from "@/components/home/sections";
import { SampleActivity } from "@/components/home/SampleActivity";

// Try first, then read: the sample activity comes straight after the hero.
// Ground rhythm: parchment, sage, parchment, sage, clay, parchment, sage, forest. No two neighbours share a ground.
export default function HomePage() {
  return (
    <>
      <Hero />
      <SampleActivity ground="sage" />
      <HowItWorks />
      <Philosophy />
      <Founders />
      <MembershipPreview />
      <Faq limit={4} />
      <InquiryCta />
    </>
  );
}
