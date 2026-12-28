import sharp from 'sharp'
import { z } from 'zod'
import { available, reserve, windowIST } from '@/lib/recordings'
import { liveIntake } from '@/lib/curators'
import { createServerSupabaseClient } from '@/lib/supabase-server'

const fields = z.object({
  id: z.uuid(),
  name: z
    .string()
    .trim()
    .min(2)
    .max(80)
    .regex(/^[^@\r\n]+$/),
  email: z.email().max(254),
  topic: z
    .string()
    .trim()
    .min(5)
    .max(240)
    .regex(/^[^@]+$/),
  slot: z.union([z.literal(''), z.iso.datetime()]),
  consent: z.enum(['on', '']),
  confirm: z.literal('yes'),
  website: z.literal(''),
})
function reply(value: object, status = 200) {
  return Response.json(value, { status, headers: { 'Cache-Control': 'no-store' } })
}
function fail(error: string, status = 400) {
  return reply({ error }, status)
}
export async function GET() {
  try {
    return reply({ slots: await available() })
  } catch {
    return fail('Calendar unavailable. Retry or send your topic without a time.', 503)
  }
}
export async function POST(req: Request) {
  if (
    req.headers.get('x-curator') !== 'confirm' ||
    (req.headers.has('sec-fetch-site') && req.headers.get('sec-fetch-site') !== 'same-origin')
  )
    return fail('Please use the collaboration form.', 403)
  if (Number(req.headers.get('content-length')) > 3300000) return fail('Choose a photo under 3 MB.', 413)
  const form = await req.formData().catch(() => null)
  if (!form) return fail('Invalid form.')
  const parsed = fields.safeParse({ consent: '', ...Object.fromEntries(form) })
  if (!parsed.success)
    return fail(
      'Check your name, email and topic. Keep email addresses and @ handles out of public fields.',
    )
  const { name, email, topic, slot, consent, id } = parsed.data
  const file = form.get('photo')
  let photo = null
  if (file && typeof file !== 'string' && file.size) {
    if (file.size > 3000000) return fail('Choose a photo under 3 MB.', 413)
    try {
      const image = sharp(Buffer.from(await file.arrayBuffer()), { limitInputPixels: 24000000 })
      const info = await image.metadata()
      if (!['jpeg', 'png', 'webp'].includes(info.format) || (info.pages ?? 1) > 1) throw Error()
      const bytes = await image.rotate().resize(256, 256).webp({ quality: 80 }).toBuffer()
      photo = bytes.toString('base64')
    } catch {
      return fail('Use a valid JPG, PNG or WebP photo under 24 megapixels.')
    }
  }
  if (consent && !photo) return fail('Add a photo to be credited publicly.')
  if (slot) {
    const { start, end } = windowIST(Date.now())
    if (Date.parse(slot) < start || Date.parse(slot) >= end)
      return fail('Choose a time from tomorrow onward in IST.', 409)
    try {
      if (!(await available()).includes(slot))
        return fail('That time has gone. Choose another slot.', 409)
    } catch {
      return fail('Could not verify the slot. Retry or send just your topic.', 503)
    }
  }
  if (!liveIntake(req.headers.get('host'))) return reply({ state: 'preview' })
  const db = createServerSupabaseClient()
  const { error } = await db.from('curator_requests').insert({
    id,
    name,
    email,
    topic,
    photo,
    consent_at: consent ? new Date().toISOString() : null,
    slot: slot || null,
    booking_state: slot ? 'requested' : 'interest',
  })
  if (error?.code === '23505') return reply({ state: 'duplicate' })
  if (error) return fail('Could not save your details. No booking was made.', 503)
  if (!slot) return reply({ state: 'interest' })
  const state = await reserve(slot, name, email).catch(() => 'unknown')
  await db.from('curator_requests').update({ booking_state: state }).eq('id', id)
  return reply({ state })
}
