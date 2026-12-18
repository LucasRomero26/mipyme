// The public URL is only known once Amplify assigns it; SITE_URL is set per environment at build time.
export function siteUrl(): URL | undefined {
  return process.env.SITE_URL ? new URL(process.env.SITE_URL) : undefined;
}
