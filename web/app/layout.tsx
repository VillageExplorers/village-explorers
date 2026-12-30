import type { Metadata, Viewport } from "next";
import { Fraunces, Nunito_Sans } from "next/font/google";
import "./globals.css";
import { file } from "@/components/journey/valley3d/model";

// Fonts are self-hosted by next/font at build time: no runtime request to Google.
const fraunces = Fraunces({
  subsets: ["latin"],
  style: ["normal", "italic"],
  axes: ["SOFT", "WONK", "opsz"],
  variable: "--font-fraunces",
  display: "swap",
});

const nunito = Nunito_Sans({
  subsets: ["latin"],
  style: ["normal", "italic"],
  axes: ["opsz"],
  variable: "--font-nunito",
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "Village Explorers · Playful learning that fits your family's week",
    template: "%s · Village Explorers",
  },
  description:
    "Weekly learning plans for children from birth to age 5: guided activities, printables and gentle prompts for parents and caregivers.",
  // Development build: keep the whole site out of search until launch is approved.
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  themeColor: "#304D3B",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

const MOTION_FLAG = `if(!matchMedia("(prefers-reduced-motion: reduce)").matches)document.documentElement.classList.add("ve-motion")`;
// The homepage's 3D world starts downloading while the page is still being read, unless this visitor will not get it (valley3d/stage.ts).
const VALLEY_FIRST = `if(location.pathname==="/"&&document.documentElement.classList.contains("ve-motion")&&!(navigator.connection&&navigator.connection.saveData)&&!(navigator.deviceMemory<=2)){var l=document.createElement("link");l.rel="preload";l.as="fetch";l.crossOrigin="anonymous";l.fetchPriority="low";l.href=${JSON.stringify(file("valley.glb"))};document.head.appendChild(l)}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    // suppressHydrationWarning: the script below adds a class to <html> before React hydrates.
    <html lang="en" className={`${fraunces.variable} ${nunito.variable}`} suppressHydrationWarning>
      <head>
        {/* Lets the public site hold the hero for its entrance animation (components/site/PageMotion.tsx). */}
        <script dangerouslySetInnerHTML={{ __html: MOTION_FLAG + ";" + VALLEY_FIRST }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
