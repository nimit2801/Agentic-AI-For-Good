import { createServerSupabaseClient } from './supabase-server'

// CURATOR_INTAKE is configured on production only. VERCEL_ENV is shared on this project.
function enabled() {
  return (
    process.env.CURATOR_INTAKE?.trim() === 'live' &&
    !!process.env.SUPABASE_SERVICE_ROLE_KEY &&
    !!process.env.NEXT_PUBLIC_SUPABASE_URL
  )
}

export function liveIntake(host: string | null) {
  return enabled() && (host === 'agenticaiforgood.com' || host === 'www.agenticaiforgood.com')
}

export type Credit = { name: string; topic: string; photo: string; slug: string; title: string }
export async function credits(slug?: string): Promise<Credit[]> {
  if (!enabled()) return []
  const query = createServerSupabaseClient()
    .from('approved_curators')
    .select('name,topic,photo,slug,title')
  if (slug) query.eq('slug', slug)
  const { data, error } = await query.order('title').limit(100)
  if (error) return []
  return (data ?? []).map(({ name, topic, photo, slug, title }) => ({ name, topic, photo, slug, title }))
}
