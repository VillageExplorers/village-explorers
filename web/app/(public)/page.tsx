import { Founders, MembershipPreview, Faq } from "@/components/home/sections";
import { TrailheadHero } from "@/components/explore/TrailheadHero";
import { BuildYourExplorer } from "@/components/explore/BuildYourExplorer";
import { LittleAdventures } from "@/components/explore/LittleAdventures";
import { WeekJournal } from "@/components/explore/WeekJournal";
import { TableTaster } from "@/components/explore/TableTaster";
import { GrowingTogether } from "@/components/explore/GrowingTogether";
import { InsideYourVillage } from "@/components/explore/InsideYourVillage";
import { BeginAdventure } from "@/components/explore/BeginAdventure";
import { Journey } from "@/components/journey/Journey";
import { DayPaint } from "@/components/storybook/DaySky";

// The homepage as a walk through the woods: Discover, Understand, Participate,
// Trust, Decide, Join. Try first (Build Your Explorer straight after the hero),
// then see a real week, the table, the cycle, the portal, the people, and join.
// Ground rhythm: parchment, sage, parchment, sage, clay, parchment, forest,
// clay, parchment, sage, forest. No two neighbours share a ground.
// The page is also one day: sunrise in the hero, noon at the week, golden
// hour at the table, dusk with the founders, night at the lantern
// (components/storybook/DaySky.tsx).
// One path runs through all of it, from the clouds to that lantern
// (components/journey).
export default function HomePage() {
  return (
    <Journey>
      <DayPaint />
      <TrailheadHero />
      <BuildYourExplorer />
      <LittleAdventures />
      <WeekJournal />
      <TableTaster />
      <GrowingTogether />
      <InsideYourVillage />
      <Founders />
      <MembershipPreview />
      <Faq limit={4} />
      <BeginAdventure />
    </Journey>
  );
}
