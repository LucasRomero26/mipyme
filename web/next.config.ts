import type { NextConfig } from "next";
import { contentSecurityPolicy } from "./src/lib/content-security-policy";

const securityHeaders = [
  {
    key: "Content-Security-Policy",
    value: contentSecurityPolicy({
      backendUrl: process.env.AMPLIFY_BACKEND_URL ?? "",
      development: process.env.NODE_ENV === "development",
    }),
  },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
];

// Amplify tells browsers to keep these prerendered pages for an hour, so a deployment would stay unseen that long. The
// pages that read data are left out: their edge cache is what keeps visitors away from the database (ADR 0001).
const PRERENDERED = "/:lang(en)?/:page(buscar|ciudadana|dejar-alertas|ingresar|nueva-contrasena|perfil|privacidad)";
const revalidated = [{ key: "Cache-Control", value: "public, max-age=0, s-maxage=3600, must-revalidate" }];

const nextConfig: NextConfig = {
  // Images are already sized for the page; optimizing them on request would wake server compute.
  images: { unoptimized: true },
  poweredByHeader: false,
  // The browser's sign-in client needs the backend's URL and publishable key, both safe to ship. The fixture build
  // (DATA_FIXTURES) signs in against an in-memory account instead.
  env: {
    AMPLIFY_BACKEND_URL: process.env.AMPLIFY_BACKEND_URL ?? "",
    AMPLIFY_BACKEND_PUBLISHABLE_KEY: process.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY ?? "",
    ACCOUNT_MODULE: process.env.DATA_FIXTURES ? "fake" : "backend",
  },
  // Spanish and English have separate root layouts, so unmatched URLs need one page outside both.
  experimental: { globalNotFound: true },
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      { source: PRERENDERED, headers: revalidated },
    ];
  },
};

export default nextConfig;
