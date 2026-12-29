type Options = { backendUrl: string; development: boolean };

// Next.js's inline scripts would need a nonce per visit, which means rendering every page on the server and waking the
// database (ADR 0001). Inline code is allowed instead, and everything else stays on the site's own origin.
export function contentSecurityPolicy({ backendUrl, development }: Options): string {
  const backend = backendUrl ? ` ${new URL(backendUrl).origin}` : "";
  return [
    "default-src 'self'",
    `script-src 'self' 'unsafe-inline'${development ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data:",
    `connect-src 'self'${backend}`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join("; ");
}
