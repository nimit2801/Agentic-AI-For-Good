import { newsletterOgImage, NEWSLETTER_OG_ALT, NEWSLETTER_OG_CONTENT_TYPE, NEWSLETTER_OG_SIZE } from '@/lib/newsletter-og'

export const alt = NEWSLETTER_OG_ALT
export const size = NEWSLETTER_OG_SIZE
export const contentType = NEWSLETTER_OG_CONTENT_TYPE

export default async function Image() {
  return newsletterOgImage({
    title: 'First issue coming soon',
    subtitle: 'A weekly tool spotlight and a short list of agentic picks.',
  })
}
