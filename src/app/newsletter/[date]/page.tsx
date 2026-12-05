import Link from 'next/link'
import type { Metadata } from 'next'
import { notFound, redirect } from 'next/navigation'
import {
  formatIssueDate,
  getPublishedIssue,
  newsletterShareMetadata,
  resolvePublicIssue,
} from '@/lib/newsletter'
import { issueOpenGraphPath, issueTwitterImagePath } from '@/lib/newsletter-routes'

export const revalidate = 300

interface Props {
  params: Promise<{ date: string }>
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { date } = await params
  const resolution = resolvePublicIssue(date)
  if (resolution !== 'published') {
    return { title: 'Newsletter | Agentic AI For Good' }
  }
  const issue = getPublishedIssue(date)
  if (!issue) return { title: 'Newsletter | Agentic AI For Good' }
  return newsletterShareMetadata({
    title: `${issue.title} | Agentic AI For Good, ${formatIssueDate(date)}`,
    description: issue.description,
    path: `/newsletter/${date}`,
    imagePath: issueOpenGraphPath(date),
    twitterImagePath: issueTwitterImagePath(date),
  })
}

export default async function NewsletterIssuePage({ params }: Props) {
  const { date } = await params
  const resolution = resolvePublicIssue(date)
  if (resolution === 'redirect') redirect('/newsletter')
  if (resolution !== 'published') notFound()

  const issue = getPublishedIssue(date)
  if (!issue) notFound()

  return (
    <div className="min-h-screen bg-[#F5F1EB] px-6 pt-32 pb-24">
      <article className="max-w-3xl mx-auto">
        <Link href="/newsletter" className="micro-label text-[#6B6560] hover:text-[#D4754E] block mb-8">
          ← ALL ISSUES
        </Link>
        <span className="micro-label text-[#D4754E] block mb-3">
          WEEKLY ISSUE · {formatIssueDate(date).toUpperCase()}
        </span>
        <h1 className="display-heading text-4xl md:text-5xl text-[#1A1A1A] mb-6">{issue.title}</h1>
        <p className="text-[#6B6560] leading-relaxed mb-10">{issue.description}</p>
        <Link
          href="/tools"
          className="inline-flex items-center gap-2 bg-[#D4754E] hover:bg-[#C0653E] text-white rounded-full px-6 py-3 text-sm font-medium transition-all duration-200"
        >
          Browse the full catalog
        </Link>
      </article>
    </div>
  )
}
