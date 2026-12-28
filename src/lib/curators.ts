import { createServerSupabaseClient } from './supabase-server'

export function liveIntake() {
  return (
    process.env.CURATOR_INTAKE === 'live' &&
    !!process.env.SUPABASE_SERVICE_ROLE_KEY &&
    !!process.env.NEXT_PUBLIC_SUPABASE_URL &&
    process.env.VERCEL_ENV !== 'preview'
  )
}

export type Credit = { name: string; topic: string; photo: string; slug: string; title: string }
export async function credits(slug?: string): Promise<Credit[]> {
  if (!liveIntake()) return []
  const query = createServerSupabaseClient()
    .from('approved_curators')
    .select('name,topic,photo,slug,title')
  if (slug) query.eq('slug', slug)
  const { data, error } = await query.order('title').limit(100)
  if (error) return []
  return (data ?? []).map(({ name, topic, photo, slug, title }) => ({ name, topic, photo, slug, title }))
}
