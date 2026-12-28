'use client'
import { useState, useRef, useEffect } from 'react'
import { ArrowRight, CalendarDays, CheckCircle2, RotateCw } from 'lucide-react'
import { indiaDate, zone } from '@/lib/recordings'
const field =
  'block w-full mt-2 rounded-xl border border-black/20 px-3 py-3 bg-white text-base font-normal focus:outline-2 focus:outline-[#ad4e28]'
const primary =
  'w-full cursor-pointer flex items-center justify-center gap-3 rounded-xl bg-[#1a1a1a] text-white p-4 font-semibold hover:bg-[#994421] disabled:opacity-50'
const date = (v: string) =>
  new Date(v).toLocaleDateString('en-IN', {
    timeZone: zone,
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
const time = (v: string) =>
  new Date(v).toLocaleTimeString('en-IN', {
    timeZone: zone,
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  })
const results: Record<string, string> = {
  preview: 'Preview complete. No details were saved and no meeting was booked.',
  booked: 'Recording booked. Look for the calendar invitation in your inbox.',
  pending: 'Your request is with Nimit. Wait for confirmation before joining.',
  interest: 'We received your idea. The team can contact you by email to arrange a time.',
  unavailable:
    'We saved your topic, but the time was taken. No booking was made. The team can follow up by email.',
  declined: 'We saved your idea. Cal could not book this time. The team can follow up by email.',
  unknown:
    'We saved your details. Check your inbox for a calendar invite before requesting another time.',
  duplicate: 'We already received this request. Check your inbox before trying again.',
}
export default function CuratorForm({ live }: { live: boolean }) {
  const [slots, show] = useState<string[]>([]),
    [loading, load] = useState(true),
    [failed, fail] = useState(false)
  const [day, choose] = useState(''),
    [slot, pick] = useState(''),
    [consent, allow] = useState(false)
  const [review, check] = useState<FormData | null>(null),
    [busy, send] = useState(false),
    [error, warn] = useState(''),
    [state, finish] = useState('')
  const requestId = useRef('')
  const top = useRef<HTMLDivElement>(null)
  function focusForm() {
    top.current?.scrollIntoView({ block: 'start' })
  }
  async function refresh() {
    load(true)
    fail(false)
    pick('')
    choose('')
    show([])
    try {
      const r = await fetch('/api/collaborate', { cache: 'no-store' })
      if (!r.ok) throw Error()
      const { slots } = await r.json()
      show(slots)
    } catch {
      fail(true)
    } finally {
      load(false)
    }
  }
  useEffect(() => {
    void refresh()
  }, [])
  function prepare(form: HTMLFormElement) {
    warn('')
    const data = new FormData(form)
    if (((data.get('photo') as File)?.size || 0) > 3000000) {
      warn('Please choose a photo under 3 MB.')
      return
    }
    if (!requestId.current) requestId.current = crypto.randomUUID()
    data.set('id', requestId.current)
    data.set('slot', slot)
    check(data)
    focusForm()
  }
  async function confirm() {
    if (!review || busy) return
    send(true)
    warn('')
    const body = new FormData()
    for (const [k, v] of review) body.append(k, v)
    body.set('confirm', 'yes')
    try {
      const r = await fetch('/api/collaborate', {
        method: 'POST',
        body,
        headers: { 'x-curator': 'confirm' },
      })
      const data = await r.json()
      if (!r.ok) {
        if (r.status === 409) void refresh()
        check(null)
        warn(data.error || 'Check your details and try again.')
        return
      }
      finish(data.state)
      check(null)
    } catch {
      warn('Connection interrupted. Check your inbox before retrying.')
    } finally {
      send(false)
      focusForm()
    }
  }
  const days = [...new Set(slots.map((s) => indiaDate(Date.parse(s))))]
  return (
    <div
      ref={top}
      className="ph-no-capture ph-block scroll-mt-32 bg-[#fffcf8] p-5 sm:p-8 border border-black/10 rounded-[24px] shadow-[0_16px_48px_#56300b0a]"
    >
      {!live && <p className="text-sm text-[#874223] mb-4">Preview only · No submissions or bookings</p>}
      {error && (
        <p role="alert" className="text-red-800 mb-4">
          {error}
        </p>
      )}
      {state ? (
        <div role="status" className="py-6">
          <CheckCircle2 className="mb-4" size={32} />
          <p className="text-xl font-semibold">{results[state]}</p>
          {state === 'preview' && (
            <button className="mt-5 underline" onClick={() => finish('')}>
              Try another topic
            </button>
          )}
        </div>
      ) : (
        <>
          <form
            hidden={!!review}
            onSubmit={(e) => {
              e.preventDefault()
              prepare(e.currentTarget)
            }}
          >
            <h2 className="text-2xl font-bold mb-5">Pitch a topic</h2>
            <input
              type="text"
              tabIndex={-1}
              autoComplete="off"
              hidden
              name="website"
              aria-hidden="true"
            />
            <div className="grid sm:grid-cols-2 gap-4 text-sm font-medium">
              <label>
                Name
                <input
                  name="name"
                  autoComplete="name"
                  required
                  minLength={2}
                  maxLength={80}
                  placeholder="Your full name"
                  className={field}
                />
              </label>
              <label>
                Email · private
                <input
                  name="email"
                  autoComplete="email"
                  required
                  type="email"
                  maxLength={254}
                  placeholder="you@example.com"
                  className={field}
                />
              </label>
              <label className="sm:col-span-2">
                What would you like to record?
                <textarea
                  className={field}
                  name="topic"
                  rows={2}
                  required
                  minLength={5}
                  maxLength={240}
                  placeholder="How I use a coding agent to triage bug reports"
                />
              </label>
              <label className="sm:col-span-2">
                Photo {consent ? '' : '(optional)'}
                <input
                  className="block mt-2 w-full text-sm file:cursor-pointer file:bg-[#eee6dc] file:rounded-lg file:px-3 file:py-2 file:mr-3"
                  type="file"
                  accept="image/jpeg,image/webp,image/png"
                  name="photo"
                  required={consent}
                />
                <span className="text-xs text-[#675e56]">JPG, PNG or WebP · Up to 3 MB</span>
              </label>
              <label className="sm:col-span-2 flex gap-3 font-normal">
                <input
                  type="checkbox"
                  name="consent"
                  className="mt-1 size-4 shrink-0 accent-[#a64924]"
                  checked={consent}
                  onChange={(e) => allow(e.target.checked)}
                />
                I give AAIFG permission to publish my name, photo and topic alongside my contribution
                after editorial review.
              </label>
            </div>
            <fieldset className="border-t border-black/10 mt-5 pt-5">
              <div className="flex items-center gap-2">
                <CalendarDays size={19} />
                <h3 className="font-semibold">Pick a recording time</h3>
                <button
                  aria-label="Refresh available slots"
                  type="button"
                  className="ml-auto cursor-pointer p-1"
                  disabled={loading}
                  onClick={refresh}
                >
                  <RotateCw size={16} />
                </button>
              </div>
              <p className="text-sm text-[#645950] mt-1 mb-3">
                Next 21 days from tomorrow · IST (UTC+5:30)
              </p>
              {loading ? (
                <p role="status">Checking Cal availability…</p>
              ) : failed || !days.length ? (
                <p role="status">
                  {failed ? 'Cal is unavailable.' : 'No openings in this period.'} Retry or send your
                  idea without a time.
                </p>
              ) : (
                <div className="grid grid-cols-2 gap-3">
                  <label className="text-sm">
                    Date
                    <select
                      className={field}
                      value={day}
                      onChange={(e) => {
                        choose(e.target.value)
                        pick('')
                      }}
                    >
                      <option value="">Decide later</option>
                      {days.map((d) => (
                        <option key={d} value={d}>
                          {date(d + 'T12:00:00Z')}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="text-sm">
                    Time (IST)
                    <select
                      className={field}
                      value={slot}
                      required={!!day}
                      disabled={!day}
                      onChange={(e) => pick(e.target.value)}
                    >
                      <option value="">Select time</option>
                      {slots
                        .filter((s) => indiaDate(Date.parse(s)) === day)
                        .map((s) => (
                          <option value={s} key={s}>
                            {time(s)}
                          </option>
                        ))}
                    </select>
                  </label>
                </div>
              )}
            </fieldset>
            <p className="my-4 text-sm text-[#645950]">
              Your email stays private. If you book, we share your name and email with Cal for the
              invitation.
            </p>
            <button className={primary}>
              Review details <ArrowRight size={18} />
            </button>
          </form>
          {review && (
            <section>
              <h2 className="text-2xl font-bold mb-4">Review your details</h2>
              <p className="break-words font-bold">{String(review.get('name'))}</p>
              <p className="break-all">{String(review.get('email'))}</p>
              <p className="my-5 break-words">{String(review.get('topic'))}</p>
              <p>{consent ? 'Public credit after review' : 'Private contribution'}</p>
              <p className="my-6 bg-[#f3ece3] rounded-xl p-4 font-medium">
                {slot
                  ? date(slot) + ' · ' + time(slot) + ' IST · 15 min with Nimit'
                  : 'Send my idea without booking a time'}
              </p>
              <button className={primary} disabled={busy} onClick={confirm}>
                {busy
                  ? 'Checking…'
                  : !live
                    ? 'Test confirmation'
                    : slot
                      ? 'Confirm and book recording'
                      : 'Confirm and send idea'}
              </button>
              <button
                disabled={busy}
                className="underline mt-5 cursor-pointer"
                onClick={() => {
                  check(null)
                  warn('')
                }}
              >
                Edit details
              </button>
            </section>
          )}
        </>
      )}
    </div>
  )
}
