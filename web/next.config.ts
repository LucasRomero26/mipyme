import type { NextConfig } from "next";

const securityHeaders = [
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
];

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
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;
