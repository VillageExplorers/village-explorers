import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import type { NextConfig } from "next";

const security = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  // Keeps one-time links and invitation tokens out of Referer headers.
  { key: "Referrer-Policy", value: "same-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
];

// A private preview in a GitHub Codespace is reached through one forwarded
// address. Only that exact address is allowed, and only in development.
const { CODESPACE_NAME, GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN, NODE_ENV } = process.env;
const codespace = NODE_ENV !== "production" && CODESPACE_NAME && GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN
  ? `${CODESPACE_NAME}-4500.${GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN}` : null;

// The homepage's 3D files are kept by browsers for good, under an address that changes when they do.
const stamp = createHash("sha256");
for (const name of readdirSync("public/journey").sort()) stamp.update(readFileSync(`public/journey/${name}`));

const nextConfig: NextConfig = {
  env: { NEXT_PUBLIC_JOURNEY_STAMP: stamp.digest("hex").slice(0, 10) },
  reactStrictMode: true,
  poweredByHeader: false,
  devIndicators: false,
  // PGlite (local Postgres) ships WebAssembly and must not be bundled.
  serverExternalPackages: ["@electric-sql/pglite"],
  experimental: { serverActions: { bodySizeLimit: "6mb", ...(codespace ? { allowedOrigins: [codespace] } : {}) } },
  ...(codespace ? { allowedDevOrigins: [codespace] } : {}),
  async headers() {
    return [
      { source: "/:path*", headers: security },
      { source: "/journey/:file", has: [{ type: "query", key: "v" }], headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }] },
      {
        source: "/:area(portal|admin|invite|sign-in|dev|api)/:path*",
        headers: [
          { key: "X-Robots-Tag", value: "noindex, nofollow" },
          { key: "Cache-Control", value: "private, no-store" },
        ],
      },
    ];
  },
};

export default nextConfig;
