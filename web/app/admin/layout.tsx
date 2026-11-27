import type { Metadata } from "next";
import { AreaPlaceholder } from "@/components/site/AreaPlaceholder";

export const metadata: Metadata = { title: "Admin", robots: { index: false, follow: false } };

/*
  Admin portal route boundary. When authentication exists, this layout
  enforces the administrator role. Until then it renders no data.
*/
export default function AdminLayout(_: { children: React.ReactNode }) {
  return (
    <AreaPlaceholder
      area="Admin portal"
      sections={[
        "Family management",
        "Enrollment",
        "Communication",
        "Forms and Documents",
        "Learning Library",
        "Lesson and Activity Builder",
        "Learning Tracker",
        "Publishing and scheduling",
        "Membership management",
      ]}
    />
  );
}
