import { describe, expect, it, vi, beforeEach } from 'vitest'
import { mockSupabaseClient } from '../__mocks__/supabase'

vi.mock('@/lib/supabase-server', () => ({
  createServerSupabaseClient: vi.fn(() => mockSupabaseClient),
}))

import sitemap from '@/app/sitemap'
import { RETIRED_NEWSLETTER_DATES } from '@/lib/newsletter-routes'
import { metadata as newsletterMetadata } from '@/app/newsletter/page'
import { GET as latestGet } from '@/app/newsletter/latest/route'
import { NEWSLETTER_EMAIL_SENDS_ENABLED } from '@/lib/newsletter'
import { GET as sendDigest } from '@/app/api/cron/send-weekly-digest/route'
import { GET as sendSpotlight } from '@/app/api/cron/send-tool-spotlight/route'
import { sendEmail } from '@/lib/email'

vi.mock('@/lib/email', () => ({
  sendEmail: vi.fn().mockResolvedValue({ success: true }),
  buildUnsubscribeUrl: vi.fn().mockReturnValue('https://agenticaiforgood.com/api/unsubscribe?token=test'),
}))

describe('sitemap and newsletter index metadata', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    const chain: any = {
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
    }
    Object.defineProperty(chain, 'then', {
      value: (resolve: (value: { data: unknown; error: unknown }) => void) =>
        Promise.resolve({ data: [], error: null }).then(resolve),
    })
    mockSupabaseClient.from = vi.fn().mockReturnValue(chain)
  })

  it('does not list retired or dated newsletter issues', async () => {
    const entries = await sitemap()
    const urls = entries.map((e) => e.url)
    expect(urls).toContain('https://agenticaiforgood.com/newsletter')
    for (const date of RETIRED_NEWSLETTER_DATES) {
      expect(urls).not.toContain(`https://agenticaiforgood.com/newsletter/${date}`)
    }
    expect(urls.some((u) => /\/newsletter\/\d{4}-\d{2}-\d{2}$/.test(u))).toBe(false)
  })

  it('exposes og:image and twitter:card metadata on the newsletter landing', () => {
    const og = newsletterMetadata.openGraph
    const tw = newsletterMetadata.twitter as { card?: string; images?: string | string[] } | undefined
    expect(og?.images).toBeDefined()
    const images = Array.isArray(og?.images) ? og.images : [og?.images]
    const first = images[0]
    const ogUrl = typeof first === 'string' ? first : (first as { url: string }).url
    expect(String(ogUrl)).toContain('/newsletter/opengraph-image')
    expect(tw?.card).toBe('summary_large_image')
    const twImages = Array.isArray(tw?.images) ? tw.images : [tw?.images]
    expect(String(twImages[0])).toContain('/newsletter/twitter-image')
  })
})

describe('GET /newsletter/latest', () => {
  it('redirects to /newsletter when no issue is published', async () => {
    const res = await latestGet()
    expect(res.status).toBe(307)
    expect(res.headers.get('location')).toBe('https://agenticaiforgood.com/newsletter')
  })
})

describe('newsletter crons stay paused', () => {
  it('does not email subscribers from the digest or spotlight jobs', async () => {
    expect(NEWSLETTER_EMAIL_SENDS_ENABLED).toBe(false)
    process.env.CRON_SECRET = 'test-cron'
    const req = new Request('http://localhost/api/cron/send-weekly-digest', {
      headers: { authorization: 'Bearer test-cron' },
    })
    const digest = await sendDigest(req)
    const spotlight = await sendSpotlight(req)
    expect(digest.status).toBe(200)
    expect(await digest.json()).toMatchObject({ skipped: true, reason: 'sends-paused', sent: 0 })
    expect(spotlight.status).toBe(200)
    expect(await spotlight.json()).toMatchObject({ skipped: true, reason: 'sends-paused', sent: 0 })
    expect(sendEmail).not.toHaveBeenCalled()
  })
})
