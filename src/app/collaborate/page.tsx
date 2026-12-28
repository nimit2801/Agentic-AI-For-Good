import { headers } from 'next/headers'
import Link from 'next/link'
import Image from 'next/image'
import { Mic2, ArrowUpRight } from 'lucide-react'
import { credits, liveIntake } from '@/lib/curators'
import CuratorForm from './CuratorForm'

export const dynamic = 'force-dynamic'
export const metadata = {
  title: 'Curate with us | Agentic AI For Good',
  description:
    'Share an agent workflow, record a short conversation with Nimit and get credit for your contribution.',
}
export default async function Collaborate() {
  const people = await credits()
  return (
    <section className="max-w-[1440px] mx-auto px-6 lg:px-[6vw] pt-36 lg:pt-44 pb-24">
      <div className="grid lg:grid-cols-[.92fr_1.08fr] gap-10 lg:gap-[6vw] items-start">
        <div className="lg:pt-5">
          <div className="micro-label flex gap-3 items-center text-[#914123]">
            <span className="w-9 h-px bg-[#b05733]" />
            Community recordings
          </div>
          <h1 className="display-heading text-[clamp(42px,6vw,82px)] mt-6 mb-5">
            Curate
            <br />
            with <span className="text-[#bc5b35]">us.</span>
          </h1>
          <p className="max-w-md text-lg text-[#534e49] leading-relaxed">
            Which AI tool earned a place in your workflow? Walk Nimit through one real task, what you
            tried and where the agent needed help.
          </p>
          <div className="flex items-center gap-3 mt-7">
            <span className="bg-[#1a1a1a] rounded-full p-3 text-white">
              <Mic2 size={19} />
            </span>
            <div>
              <strong>15 minutes with Nimit Savant</strong>
              <p className="text-sm text-[#645950]">Online · Bring a demo or a story</p>
            </div>
          </div>
          <svg
            aria-hidden="true"
            className="hidden lg:block mt-10 w-full max-w-[435px]"
            viewBox="0 0 408 92"
          >
            {Array.from({ length: 68 }, (_, i) => {
              const size = 4 + Math.abs(Math.sin(i * 1.78) * Math.cos(i * 0.151) * Math.sin(i / 21)) * 77
              return (
                <rect
                  key={i}
                  x={i * 6}
                  y={(92 - size) / 2}
                  width={3.1}
                  height={size}
                  rx={1.55}
                  fill={i < 42 ? '#cc6940' : '#cfc6b9'}
                />
              )
            })}
          </svg>
          <a
            href="#credits"
            className="inline-flex items-center gap-1 underline underline-offset-4 mt-6 text-sm"
          >
            How curator credits work ↓
          </a>
        </div>
        <CuratorForm live={liveIntake((await headers()).get('host'))} />
      </div>
      <section id="credits" className="scroll-mt-32 border-t border-black/15 mt-16 pt-10">
        <h2 className="display-heading text-3xl">Curator credits</h2>
        <p className="mt-3 text-[#635951] max-w-2xl">
          With your permission, we’ll feature your name, photo and topic here when we publish your story.
          Readers can follow the link to your work. You can also contribute privately.
        </p>
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 mt-6">
          {people.map((c, i) => (
            <Link
              key={i}
              href={'/stories/' + encodeURIComponent(c.slug)}
              className="flex gap-4 items-start p-5 bg-white rounded-2xl"
            >
              <Image
                width={64}
                height={64}
                className="rounded-full"
                unoptimized
                src={'data:image/webp;base64,' + c.photo}
                alt=""
              />
              <div className="break-words min-w-0">
                <strong>{c.name}</strong>
                <p className="text-sm mb-3">{c.topic}</p>
                <span className="underline text-[#914123]">
                  {c.title}
                  <ArrowUpRight size={16} className="inline" />
                </span>
              </div>
            </Link>
          ))}
        </div>
      </section>
    </section>
  )
}
