import type { Metadata } from "next";
import { AreaPlaceholder } from "@/components/site/AreaPlaceholder";

export const metadata: Metadata = { title: "Family Portal", robots: { index: false, follow: false } };

/*
  Family portal route boundary. When authentication exists, this layout
  is where the session check and family-role guard go (with middleware as
  a first gate). Until then it renders no data and ignores child routes.
*/
export default function PortalLayout(_: { children: React.ReactNode }) {
  return (
    <AreaPlaceholder
      area="Family portal"
      sections={[
        "Dashboard",
        "My Explorer profile",
        "Learning Tracker",
        "Communication",
        "Forms and Documents",
        "Activities",
        "Lessons",
        "Calendar",
        "Family resources",
      ]}
    />
  );
}
