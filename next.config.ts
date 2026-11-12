import type { NextConfig } from "next";

/**
 * Security headers that cannot change how a page renders. A full script/style CSP needs nonces
 * for Next's inline scripts and an allowlist for the hero videos: tracked in PLAN §12.
 */
const securityHeaders = [
  { key: "Content-Security-Policy", value: "frame-ancestors 'none'; base-uri 'self'; object-src 'none'; form-action 'self'" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=(), payment=(self)" },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
];

const nextConfig: NextConfig = {
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
  cacheComponents: true,
  /* Publishing sends the ticket image (≤1.5 MB) and, for PDFs, the original (≤2.5 MB). */
  experimental: { serverActions: { bodySizeLimit: "4.4mb" } },
  /* sharp is native: keep it out of the server bundle. */
  serverExternalPackages: ["sharp"],
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
