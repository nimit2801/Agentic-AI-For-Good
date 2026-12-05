import { getPublishedIssue } from '@/lib/newsletter'
import { newsletterOgImage, NEWSLETTER_OG_ALT, NEWSLETTER_OG_CONTENT_TYPE, NEWSLETTER_OG_SIZE } from '@/lib/newsletter-og'

export const alt = NEWSLETTER_OG_ALT
export const size = NEWSLETTER_OG_SIZE
export const contentType = NEWSLETTER_OG_CONTENT_TYPE

export default async function Image({ params }: { params: Promise<{ date: string }> }) {
  const { date } = await params
  const issue = getPublishedIssue(date)
  return newsletterOgImage({
    title: issue?.title ?? 'Agentic AI For Good Newsletter',
    subtitle: issue?.description ?? 'A weekly tool spotlight and a short list of agentic picks.',
  })
}
