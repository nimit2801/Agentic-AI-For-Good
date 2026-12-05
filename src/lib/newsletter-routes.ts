/** Public newsletter URL rules. Safe to import from next.config.ts. */

export const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? 'https://agenticaiforgood.com'

/** The 12 issues that were on the public archive. They redirect to /newsletter and must not be republished. */
export const RETIRED_NEWSLETTER_DATES = [
  '2026-10-12',
  '2026-10-19',
  '2026-10-26',
  '2026-11-02',
  '2026-11-09',
  '2026-11-12',
  '2026-11-17',
  '2026-11-19',
  '2026-11-24',
  '2026-11-26',
  '2026-12-01',
  '2026-12-03',
] as const

export type RetiredNewsletterDate = (typeof RETIRED_NEWSLETTER_DATES)[number]

export function isRetiredNewsletterDate(date: string): date is RetiredNewsletterDate {
  return (RETIRED_NEWSLETTER_DATES as readonly string[]).includes(date)
}

export function isValidDateKey(date: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(date) && !Number.isNaN(Date.parse(`${date}T00:00:00Z`))
}

/** Permanent redirects so retired issue URLs cannot come back as 200s. /newsletter/latest is handled in the route so it can point at a future published issue. */
export function retiredNewsletterRedirects(): { source: string; destination: string; permanent: boolean }[] {
  return RETIRED_NEWSLETTER_DATES.map((date) => ({
    source: `/newsletter/${date}`,
    destination: '/newsletter',
    permanent: true,
  }))
}

export const NEWSLETTER_OG_PATH = '/newsletter/opengraph-image'
export const NEWSLETTER_TWITTER_IMAGE_PATH = '/newsletter/twitter-image'

export function issueOpenGraphPath(date: string): string {
  return `/newsletter/${date}/opengraph-image`
}

export function issueTwitterImagePath(date: string): string {
  return `/newsletter/${date}/twitter-image`
}
