// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import sharp from 'sharp'
import { available, windowIST } from '@/lib/recordings'
import { credits } from '@/lib/curators'
import { GET, POST } from '@/app/api/collaborate/route'

const mocks = vi.hoisted(() => ({
  insert: vi.fn(),
  update: vi.fn(),
  select: vi.fn(),
}))
vi.mock('@/lib/supabase-server', () => ({ createServerSupabaseClient: () => ({ from: () => mocks }) }))
const api = vi.fn()
const start = '2026-12-31T18:30:00.000Z'
const options = (times = [start]) =>
  Response.json({ status: 'success', data: { day: times.map((start) => ({ start })) } })
const post = (values: Record<string, string | File> = {}, host = 'agenticaiforgood.com') => {
  const form = new FormData()
  for (const [key, value] of Object.entries({
    name: 'Test User',
    email: 'test@example.org',
    topic: 'Testing data pipelines',
    id: crypto.randomUUID(),
    website: '',
    slot: '',
    confirm: 'yes',
    ...values,
  }))
    form.set(key, value)
  return POST(
    new Request('https://example.org/api/collaborate', {
      method: 'POST',
      headers: { 'x-curator': 'confirm', host },
      body: form,
    }),
  )
}
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-31T18:29:59Z'))
  vi.stubGlobal('fetch', api.mockReset())
  vi.stubEnv('CURATOR_INTAKE', 'live')
  vi.stubEnv('VERCEL_ENV', 'production')
  vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'test')
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://example.org')
  mocks.insert.mockResolvedValue({ error: null })
  mocks.update.mockReturnValue({ eq: vi.fn() })
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})
describe('recording window and Cal', () => {
  it('moves midnight by IST across the new year, excluding today and duplicates', async () => {
    api.mockResolvedValueOnce(
      options(['2026-12-31T18:29:59Z', start, start, 'bad', '2027-01-21T18:30:00Z']),
    )
    expect(await available()).toEqual([start])
    expect(new Date(windowIST(Date.parse(start)).start).toISOString()).toBe('2027-01-01T18:30:00.000Z')
  })
  it('rejects today and slots that have disappeared without a write', async () => {
    expect((await post({ slot: '2026-12-31T18:29:59.000Z' })).status).toBe(409)
    api.mockResolvedValueOnce(options([]))
    expect((await post({ slot: start })).status).toBe(409)
    expect(mocks.insert).not.toHaveBeenCalled()
    expect(api).toHaveBeenCalledTimes(1)
  })
  it('surfaces a calendar outage', async () => {
    api.mockRejectedValueOnce(new Error())
    expect((await GET()).status).toBe(503)
  })
  it('keeps preview and localhost read-only even with production variables', async () => {
    for (const host of ['preview.vercel.app', 'localhost:3000', 'agenticaiforgood.com.example.org']) {
      expect(await (await post({}, host)).json()).toEqual({ state: 'preview' })
    }
    expect(mocks.insert).not.toHaveBeenCalled()
    expect(api).not.toHaveBeenCalled()
  })
  it('uses the production-only switch on AAIFG when the global environment label is shared', async () => {
    vi.stubEnv('VERCEL_ENV', 'preview')
    expect(await (await post({}, 'www.agenticaiforgood.com')).json()).toEqual({ state: 'interest' })
  })
  it('reviews in preview with only a read', async () => {
    vi.stubEnv('CURATOR_INTAKE', undefined)
    api.mockResolvedValueOnce(options())
    expect(await (await post({ slot: start })).json()).toEqual({ state: 'preview' })
    expect(mocks.insert).not.toHaveBeenCalled()
    expect(api).toHaveBeenCalledTimes(1)
  })
  it('requires confirmation and records an explicit booking without forwarding topic or photo', async () => {
    expect((await post({ slot: start, confirm: 'no' })).status).toBe(400)
    expect(api).not.toHaveBeenCalled()
    api
      .mockResolvedValueOnce(options())
      .mockResolvedValueOnce(Response.json({ data: { status: 'accepted' } }))
    expect(await (await post({ slot: start })).json()).toEqual({ state: 'booked' })
    expect(JSON.parse(api.mock.calls[1][1].body)).toEqual({
      start,
      username: 'nimit2801',
      eventTypeSlug: 'aaifg',
      attendee: {
        name: 'Test User',
        email: 'test@example.org',
        language: 'en',
        timeZone: 'Asia/Kolkata',
      },
    })
  })
  it('does not book duplicates', async () => {
    mocks.insert.mockResolvedValueOnce({ error: { code: '23505' } })
    api.mockResolvedValueOnce(options())
    expect(await (await post({ slot: start })).json()).toEqual({ state: 'duplicate' })
    expect(api).toHaveBeenCalledTimes(1)
  })
  it('reports booking conflicts without claiming success', async () => {
    api.mockResolvedValueOnce(options()).mockResolvedValueOnce(new Response(null, { status: 409 }))
    expect(await (await post({ slot: start })).json()).toEqual({ state: 'unavailable' })
  })
})
describe('private submissions and credit', () => {
  it('accepts private interest with no booking or email in the response', async () => {
    expect(await (await post()).json()).toEqual({ state: 'interest' })
    expect(mocks.insert.mock.calls[0][0].consent_at).toBeNull()
    expect(api).not.toHaveBeenCalled()
  })
  it('rejects invalid fields and fake photos', async () => {
    for (const fields of [
      { email: 'bad' },
      { topic: 'test@example.org' },
      { consent: 'on' },
      { photo: new File(['fake'], 'test.jpg', { type: 'image/jpeg' }) },
    ] as Record<string, string | File>[])
      expect((await post(fields)).status).toBe(400)
    expect(mocks.insert).not.toHaveBeenCalled()
  })
  it('re-encodes opted-in photo and ignores approval from the client', async () => {
    const img = await sharp({ create: { width: 10, height: 10, channels: 3, background: 'red' } })
      .png()
      .toBuffer()
    const photo = new File([new Uint8Array(img)], 'test.png')
    expect((await post({ photo, consent: 'on', approved: 'yes' })).status).toBe(200)
    const row = mocks.insert.mock.calls[0][0]
    expect(row).not.toHaveProperty('approved')
    expect(row.consent_at).toBeTruthy()
    expect((await sharp(Buffer.from(row.photo, 'base64')).metadata()).format).toBe('webp')
  })
  it('whitelists only public fields even if a query unexpectedly returns extra columns', async () => {
    mocks.select.mockReturnValue({
      order: () => ({
        limit: () => ({
          data: [
            {
              name: 'Tester',
              topic: 'Workflow',
              email: 'redacted@example.org',
              slot: start,
              slug: 'article',
              title: 'Title',
              photo: 'photo',
            },
          ],
        }),
      }),
    })
    expect(await credits()).toEqual([
      { name: 'Tester', topic: 'Workflow', slug: 'article', title: 'Title', photo: 'photo' },
    ])
  })
})
