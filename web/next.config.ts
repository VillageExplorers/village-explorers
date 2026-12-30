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

const nextConfig: NextConfig = {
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
