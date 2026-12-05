/** @vitest-environment node */
import { describe, expect, it } from 'vitest'
import { newsletterOgImage, NEWSLETTER_OG_CONTENT_TYPE, NEWSLETTER_OG_SIZE } from '@/lib/newsletter-og'
import NewsletterOg, { contentType, size } from '@/app/newsletter/opengraph-image'

const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47])

async function assertPng(res: Response) {
  expect(res).toBeInstanceOf(Response)
  const type = res.headers.get('content-type') ?? ''
  expect(type.includes('image/png') || type.includes(NEWSLETTER_OG_CONTENT_TYPE)).toBe(true)
  const buf = Buffer.from(await res.arrayBuffer())
  expect(buf.byteLength).toBeGreaterThan(1000)
  expect(buf.subarray(0, 4).equals(PNG_MAGIC)).toBe(true)
}

describe('newsletter OG banners', () => {
  it('is 1200x630 png', () => {
    expect(NEWSLETTER_OG_SIZE).toEqual({ width: 1200, height: 630 })
    expect(size).toEqual({ width: 1200, height: 630 })
    expect(contentType).toBe('image/png')
  })

  it('renders a PNG for the landing banner', async () => {
    const res = await NewsletterOg()
    await assertPng(res as unknown as Response)
  })

  it('renders a PNG for a titled issue banner', async () => {
    const res = await newsletterOgImage({
      title: 'Tool spotlight: Firecrawl',
      subtitle: 'The API to search, scrape, and interact with the web for AI',
    })
    await assertPng(res as unknown as Response)
  })
})
