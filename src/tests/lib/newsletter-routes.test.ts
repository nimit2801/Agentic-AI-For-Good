import { describe, expect, it } from 'vitest'
import {
  RETIRED_NEWSLETTER_DATES,
  isRetiredNewsletterDate,
  isValidDateKey,
  retiredNewsletterRedirects,
} from '@/lib/newsletter-routes'
import {
  NEWSLETTER_EMAIL_SENDS_ENABLED,
  PUBLISHED_ISSUES,
  filterPublishedIssues,
  getPublishedIssue,
  listIssues,
  newsletterShareMetadata,
  newsletterSitemapEntries,
  resolvePublicIssue,
} from '@/lib/newsletter'
import { NEWSLETTER_SPOTLIGHTS } from '@/data/newsletter-spotlights'

const RETIRED = [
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
]

describe('retired newsletter routes', () => {
  it('lists all 12 retired public issues', () => {
    expect([...RETIRED_NEWSLETTER_DATES]).toEqual(RETIRED)
  })

  it('builds permanent redirects from each retired URL to /newsletter', () => {
    const redirects = retiredNewsletterRedirects()
    expect(redirects).toHaveLength(12)
    for (const date of RETIRED) {
      expect(redirects).toContainEqual({
        source: `/newsletter/${date}`,
        destination: '/newsletter',
        permanent: true,
      })
    }
    expect(redirects.some((r) => r.source === '/newsletter/latest')).toBe(false)
  })

  it('marks only those dates as retired', () => {
    expect(isRetiredNewsletterDate('2026-12-03')).toBe(true)
    expect(isRetiredNewsletterDate('2026-12-07')).toBe(false)
    expect(isValidDateKey('2026-12-03')).toBe(true)
    expect(isValidDateKey('not-a-date')).toBe(false)
  })
})

describe('public archive', () => {
  it('has no published issues, so the public list is empty', async () => {
    expect(PUBLISHED_ISSUES).toEqual([])
    expect(await listIssues(new Date('2026-12-06T10:00:00+05:30'))).toEqual([])
  })

  it('redirects retired dates and 404s unpublished dates', () => {
    expect(resolvePublicIssue('2026-11-24')).toBe('redirect')
    expect(resolvePublicIssue('2026-12-03')).toBe('redirect')
    expect(resolvePublicIssue('2026-12-08')).toBe('notfound')
    expect(resolvePublicIssue('latest')).toBe('notfound')
  })

  it('never republishes a retired date even if it is added to a publish list', () => {
    const sneaked = filterPublishedIssues([
      {
        date: '2026-11-24',
        kind: 'digest',
        title: 'Should not appear',
        description: 'Retired',
      },
      {
        date: '2026-12-10',
        kind: 'weekly',
        title: 'Future issue',
        description: 'A new weekly issue',
      },
    ], new Date('2026-12-15T10:00:00+05:30'))
    expect(sneaked.map((i) => i.date)).toEqual(['2026-12-10'])
  })

  it('keeps a future published issue unpublished until its date', () => {
    expect(getPublishedIssue('2099-01-01')).toBeNull()
  })
})

describe('sitemap entries', () => {
  it('includes /newsletter and no retired or dated issue URLs', () => {
    const entries = newsletterSitemapEntries(new Date('2026-12-06T10:00:00+05:30'))
    const urls = entries.map((e) => e.url)
    expect(urls).toContain('https://agenticaiforgood.com/newsletter')
    for (const date of RETIRED) {
      expect(urls.some((u) => u.endsWith(`/newsletter/${date}`))).toBe(false)
    }
    expect(urls.some((u) => /\/newsletter\/\d{4}-\d{2}-\d{2}$/.test(u))).toBe(false)
  })
})

describe('share metadata', () => {
  it('sets Open Graph and Twitter summary_large_image banners', () => {
    const meta = newsletterShareMetadata({
      title: 'Agentic AI For Good Newsletter',
      description: 'First issue coming soon. Sign up for a weekly tool spotlight and a short list of agentic picks from Agentic AI For Good.',
      path: '/newsletter',
      imagePath: '/newsletter/opengraph-image',
      twitterImagePath: '/newsletter/twitter-image',
    })
    expect(meta.openGraph.images[0]).toMatchObject({
      url: 'https://agenticaiforgood.com/newsletter/opengraph-image',
      width: 1200,
      height: 630,
    })
    expect(meta.openGraph.title).toBe('Agentic AI For Good Newsletter')
    expect(meta.openGraph.description).toContain('First issue coming soon')
    expect(meta.twitter.card).toBe('summary_large_image')
    expect(meta.twitter.images).toEqual(['https://agenticaiforgood.com/newsletter/twitter-image'])
    expect(meta.alternates.canonical).toBe('https://agenticaiforgood.com/newsletter')
  })
})

describe('email sends', () => {
  it('pauses digest and spotlight blasts until a new issue is approved', () => {
    expect(NEWSLETTER_EMAIL_SENDS_ENABLED).toBe(false)
  })
})

describe('spotlight source (non-public)', () => {
  it('keeps the four spotlight writeups for a future welcome email', () => {
    expect(NEWSLETTER_SPOTLIGHTS.map((s) => s.name)).toEqual([
      'Hermes Agent',
      'AutoGPT',
      'n8n',
      'Firecrawl',
    ])
    expect(NEWSLETTER_SPOTLIGHTS.map((s) => s.date)).toEqual([
      '2026-11-12',
      '2026-11-26',
      '2026-11-19',
      '2026-12-03',
    ])
  })
})
