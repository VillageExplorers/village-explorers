import { Founders, MembershipPreview, Faq } from "@/components/home/sections";
import { TrailheadHero } from "@/components/explore/TrailheadHero";
import { BuildYourExplorer } from "@/components/explore/BuildYourExplorer";
import { LittleAdventures } from "@/components/explore/LittleAdventures";
import { WeekJournal } from "@/components/explore/WeekJournal";
import { TableTaster } from "@/components/explore/TableTaster";
import { GrowingTogether } from "@/components/explore/GrowingTogether";
import { InsideYourVillage } from "@/components/explore/InsideYourVillage";
import { BeginAdventure } from "@/components/explore/BeginAdventure";
import { siteContent } from "@/lib/site/content";
import { WoodlandTrail } from "@/components/explore/WoodlandTrail";

// The homepage as a walk through the woods: Discover, Understand, Participate,
// Trust, Decide, Join. Try first (Build Your Explorer straight after the hero),
// then see a real week, the table, the cycle, the portal, the people, and join.
// Ground rhythm: parchment, sage, parchment, sage, clay, parchment, forest,
// clay, parchment, sage, forest. No two neighbours share a ground.
export default async function HomePage() {
  const { how_it_works: how } = await siteContent();
  return (
    <>
      <WoodlandTrail />
      <TrailheadHero />
      <BuildYourExplorer />
      <LittleAdventures />
      <WeekJournal />
      <TableTaster />
      <GrowingTogether steps={how.steps} />
      <InsideYourVillage />
      <Founders />
      <MembershipPreview />
      <Faq limit={4} />
      <BeginAdventure />
    </>
  );
}
