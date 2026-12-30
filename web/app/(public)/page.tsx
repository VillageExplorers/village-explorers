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
import { Rise } from "@/components/journey/Rise";
import { DayPaint } from "@/components/storybook/DaySky";
import { siteContent } from "@/lib/site/content";

// The homepage as a walk through the woods: Discover, Understand, Participate,
// Trust, Decide, Join. Try first (Build Your Explorer straight after the hero),
// then see a real week, the table, the cycle, the portal, the people, and join.
// It is one landscape: the valley under the hero carries on down the page, and
// a Rise rolls the ground from each section to the next.
// The page is also one day: sunrise in the hero, noon at the week, golden
// hour at the table, dusk with the founders, night at the lantern
// (components/storybook/DaySky.tsx).
// One path runs through all of it, from the clouds to that lantern
// (components/journey).
export default async function HomePage() {
  const { how_it_works: how } = await siteContent();
  return (
    <Journey>
      <DayPaint />
      <TrailheadHero />
      <BuildYourExplorer />
      <Rise to="philosophy" />
      <LittleAdventures />
      <Rise to="week" />
      <WeekJournal />
      <Rise to="table" />
      <TableTaster />
      <Rise to="how-it-works" />
      <GrowingTogether steps={how.steps} />
      <Rise to="inside" />
      <InsideYourVillage />
      <Rise to="founders" />
      <Founders />
      <Rise to="memberships" />
      <MembershipPreview />
      <Rise to="faq" />
      <Faq limit={4} />
      <Rise to="join" />
      <BeginAdventure />
    </Journey>
  );
}
