import type { Metadata } from 'next'
import Link from 'next/link'
import SubscribeWidget from '@/components/SubscribeWidget'
import {
  NEWSLETTER_INDEX_DESCRIPTION,
  NEWSLETTER_INDEX_TITLE,
  formatIssueDate,
  listIssues,
  newsletterShareMetadata,
} from '@/lib/newsletter'
import { NEWSLETTER_OG_PATH, NEWSLETTER_TWITTER_IMAGE_PATH } from '@/lib/newsletter-routes'

export const revalidate = 3600

export const metadata: Metadata = newsletterShareMetadata({
  title: NEWSLETTER_INDEX_TITLE,
  description: NEWSLETTER_INDEX_DESCRIPTION,
  path: '/newsletter',
  imagePath: NEWSLETTER_OG_PATH,
  twitterImagePath: NEWSLETTER_TWITTER_IMAGE_PATH,
})

export default async function NewsletterIndexPage() {
  const issues = await listIssues()

  return (
    <div className="min-h-screen bg-[#F5F1EB] px-6 pt-32 pb-24">
      <div className="max-w-3xl mx-auto">
        <span className="micro-label text-[#D4754E] block mb-3">NEWSLETTER</span>

        {issues.length === 0 ? (
          <>
            <h1 className="display-heading text-4xl md:text-5xl text-[#1A1A1A] mb-4">FIRST ISSUE COMING SOON</h1>
            <p className="text-[#6B6560] leading-relaxed mb-10 max-w-xl">
              One email a week from Agentic AI For Good: a tool spotlight plus a short list of agentic picks.
              If the week is quiet, we skip the send.
            </p>
            <div className="bg-white rounded-3xl border border-[#1A1A1A]/5 p-8">
              <p className="text-[#1A1A1A] font-semibold mb-2">Get it in your inbox</p>
              <p className="text-[#6B6560] text-sm mb-6">No spam. Unsubscribe anytime.</p>
              <SubscribeWidget source="newsletter_page" />
            </div>
          </>
        ) : (
          <>
            <h1 className="display-heading text-4xl md:text-5xl text-[#1A1A1A] mb-4">EVERY ISSUE</h1>
            <p className="text-[#6B6560] leading-relaxed mb-10 max-w-xl">
              One email a week from Agentic AI For Good: a tool spotlight plus a short list of agentic picks.
              If the week is quiet, we skip the send.
            </p>
            <ul className="space-y-3 mb-12">
              {issues.map((issue) => (
                <li key={`${issue.kind}-${issue.date}`}>
                  <Link
                    href={`/newsletter/${issue.date}`}
                    className="flex items-center justify-between gap-4 bg-white rounded-2xl border border-[#1A1A1A]/5 px-6 py-5 hover:border-[#D4754E]/40 transition-colors"
                  >
                    <div>
                      <span className="micro-label text-[#6B6560] block mb-1">{formatIssueDate(issue.date)}</span>
                      <span className="text-[#1A1A1A] font-semibold">{issue.title}</span>
                    </div>
                    <span className="text-[#D4754E] text-sm font-medium">Read</span>
                  </Link>
                </li>
              ))}
            </ul>
            <div className="bg-white rounded-3xl border border-[#1A1A1A]/5 p-8">
              <p className="text-[#1A1A1A] font-semibold mb-2">Get the next one in your inbox</p>
              <p className="text-[#6B6560] text-sm mb-6">No spam. Unsubscribe anytime.</p>
              <SubscribeWidget source="newsletter_page" />
            </div>
          </>
        )}
      </div>
    </div>
  )
}
