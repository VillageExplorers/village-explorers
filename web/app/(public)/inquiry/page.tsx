import { permanentRedirect } from "next/navigation";
import { join } from "@/content/site";

// Joining has one route. Old links to /inquiry land on the same form.
export default function InquiryPage() {
  permanentRedirect(join.href);
}
