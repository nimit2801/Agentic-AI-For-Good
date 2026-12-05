import { createServerSupabaseClient } from '@/lib/supabase-server'
import {
  SITE_URL,
  isRetiredNewsletterDate,
  isValidDateKey,
} from '@/lib/newsletter-routes'

export { SITE_URL, isRetiredNewsletterDate, isValidDateKey } from '@/lib/newsletter-routes'
export {
  RETIRED_NEWSLETTER_DATES,
  retiredNewsletterRedirects,
  NEWSLETTER_OG_PATH,
  NEWSLETTER_TWITTER_IMAGE_PATH,
  issueOpenGraphPath,
  issueTwitterImagePath,
} from '@/lib/newsletter-routes'

const DAY_MS = 24 * 60 * 60 * 1000
const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000

export type IssueKind = 'digest' | 'spotlight' | 'weekly'

export interface IssueRef {
  date: string // YYYY-MM-DD in IST
  kind: IssueKind
  title: string
  description: string
}

export interface NewsletterTool {
  name: string
  slug: string
  tagline?: string | null
  description: string
  category: string
  pricing: string
  is_open_source: boolean
  github_stars?: number | null
  use_cases?: string[] | null
  install_command?: string | null
  url?: string | null
}

/**
 * Public archive is an explicit allow-list only. The old schedule
 * (LEGACY_DIGEST_DATES plus every Tuesday) must not add pages.
 * Add a row here when a new issue is ready to go live.
 */
export const PUBLISHED_ISSUES: IssueRef[] = []

/**
 * Pause digest and spotlight email blasts until the first new-format
 * issue is approved. Sign-up welcome mail is unchanged and is not sent
 * by this flag. Do not flip this on as part of a deploy that only
 * clears the public archive.
 */
export const NEWSLETTER_EMAIL_SENDS_ENABLED = false

/** Calendar date in IST for a given instant. */
export function istDateKey(d: Date = new Date()): string {
  return new Date(d.getTime() + IST_OFFSET_MS).toISOString().slice(0, 10)
}

export function issueUrl(date: string): string {
  return `${SITE_URL}/newsletter/${date}`
}

export function formatIssueDate(date: string): string {
  return new Date(`${date}T12:00:00Z`).toLocaleDateString('en-US', {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  })
}

export function filterPublishedIssues(issues: IssueRef[], now: Date = new Date()): IssueRef[] {
  const today = istDateKey(now)
  return issues
    .filter((issue) => issue.date <= today && !isRetiredNewsletterDate(issue.date))
    .sort((a, b) => b.date.localeCompare(a.date))
}

/** Public issues only. Retired dates and the old Tuesday schedule never appear. */
export async function listIssues(now: Date = new Date()): Promise<IssueRef[]> {
  return filterPublishedIssues(PUBLISHED_ISSUES, now)
}

export type PublicIssueResolution = 'redirect' | 'notfound' | 'published'

export function resolvePublicIssue(date: string, now: Date = new Date()): PublicIssueResolution {
  if (!isValidDateKey(date)) return 'notfound'
  if (isRetiredNewsletterDate(date)) return 'redirect'
  if (filterPublishedIssues(PUBLISHED_ISSUES, now).some((issue) => issue.date === date)) {
    return 'published'
  }
  return 'notfound'
}

export function getPublishedIssue(date: string, now: Date = new Date()): IssueRef | null {
  return filterPublishedIssues(PUBLISHED_ISSUES, now).find((issue) => issue.date === date) ?? null
}

export function newsletterSitemapEntries(now: Date = new Date()): { url: string; lastModified: Date; changeFrequency: 'weekly'; priority: number }[] {
  const entries = [
    {
      url: `${SITE_URL}/newsletter`,
      lastModified: now,
      changeFrequency: 'weekly' as const,
      priority: 0.7,
    },
  ]
  for (const issue of filterPublishedIssues(PUBLISHED_ISSUES, now)) {
    entries.push({
      url: issueUrl(issue.date),
      lastModified: now,
      changeFrequency: 'weekly' as const,
      priority: 0.6,
    })
  }
  return entries
}

/** Tools approved in the 7 days before `end`. Used by the digest cron when sends are enabled. */
export async function getDigestTools(end: Date): Promise<NewsletterTool[]> {
  const supabase = createServerSupabaseClient()
  const start = new Date(end.getTime() - 7 * DAY_MS)
  const { data, error } = await supabase
    .from('tools')
    .select('name, slug, tagline, description, category, pricing, is_open_source')
    .eq('approved', true)
    .gte('created_at', start.toISOString())
    .lt('created_at', end.toISOString())
    .order('created_at', { ascending: false })
  if (error) throw new Error(error.message)
  return (data ?? []) as NewsletterTool[]
}

export const NEWSLETTER_INDEX_TITLE = 'Agentic AI For Good Newsletter'
export const NEWSLETTER_INDEX_DESCRIPTION =
  'First issue coming soon. Sign up for a weekly tool spotlight and a short list of agentic picks from Agentic AI For Good.'

export function newsletterShareMetadata(opts: {
  title: string
  description: string
  path: string
  imagePath: string
  twitterImagePath?: string
}): {
  title: string
  description: string
  alternates: { canonical: string }
  openGraph: {
    title: string
    description: string
    url: string
    siteName: string
    type: 'website'
    images: { url: string; width: number; height: number; alt: string }[]
  }
  twitter: {
    card: 'summary_large_image'
    title: string
    description: string
    images: string[]
  }
} {
  const url = `${SITE_URL}${opts.path}`
  const image = opts.imagePath.startsWith('http') ? opts.imagePath : `${SITE_URL}${opts.imagePath}`
  const twitterImage = opts.twitterImagePath
    ? opts.twitterImagePath.startsWith('http')
      ? opts.twitterImagePath
      : `${SITE_URL}${opts.twitterImagePath}`
    : image
  return {
    title: opts.title,
    description: opts.description,
    alternates: { canonical: url },
    openGraph: {
      title: opts.title,
      description: opts.description,
      url,
      siteName: 'Agentic AI For Good',
      type: 'website',
      images: [{ url: image, width: 1200, height: 630, alt: opts.title }],
    },
    twitter: {
      card: 'summary_large_image',
      title: opts.title,
      description: opts.description,
      images: [twitterImage],
    },
  }
}
