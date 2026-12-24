import { createServerSupabaseClient } from '@/lib/supabase-server'
import type { Tool } from '@/lib/supabase'
import { NextResponse } from 'next/server'
import OpenAI from 'openai'
import { reviewedMatch } from '@/lib/reviewed-matches'

export async function POST(req: Request) {
  try {
    const {
      query, limit = 10, threshold = 0.5, useSemantic = true, category, tags,
    } = await req.json()

    if (typeof query !== 'string' || !query.trim()) {
      return NextResponse.json({ results: [], count: 0, method: 'none' })
    }
    if (!Number.isInteger(limit) || limit < 1 || limit > 100 ||
        (tags != null && (!Array.isArray(tags) || tags.some((tag: unknown) => typeof tag !== 'string')))) {
      return NextResponse.json({ error: 'Invalid limit or tags' }, { status: 400 })
    }

    const supabase = createServerSupabaseClient()
    const semantic = useSemantic && !!process.env.OPENAI_API_KEY
    const matches = (tool: Tool) => (!category || tool.category === category) &&
      (!tags?.length || tool.tags?.some(tag => tags.includes(tag)))
    const respond = (results: Tool[], method: string) =>
      NextResponse.json({ results, count: results.length, method })

    // Reviewed workflows must remain visible even if their vector is missing.
    const slug = reviewedMatch(query)
    if (slug) {
      const { data, error } = await supabase.from('tools').select('*')
        .eq('approved', true).eq('slug', slug).limit(1)
      if (!error && data?.length && matches(data[0])) return respond(data, 'reviewed')
    }

    if (semantic) {
      try {
        const openai = new OpenAI({ maxRetries: 0, timeout: 4000 })
        const embedding = await openai.embeddings.create({
          model: 'text-embedding-3-small', input: query, dimensions: 1536,
        })
        const { data, error } = await supabase.rpc('search_tools', {
          query_embedding: embedding.data[0].embedding,
          match_threshold: threshold,
          match_count: limit,
          filter_category: category || null,
          filter_tags: tags?.length ? tags : null,
        })
        if (!error && data?.length) return respond(data, 'semantic')
      } catch {
        // A provider outage or exhausted credits must not disable catalog search.
        console.warn('Semantic search unavailable, using keywords')
      }
    }

    const keywords = async (text: string, count: number): Promise<Tool[]> => {
      const { data, error } = await supabase.rpc('keyword_search_tools', {
        search_query: text, match_count: count,
      })
      if (error) {
        // Keep a plain text path for databases missing the keyword RPC.
        const literal = text.replace(/[^\p{L}\p{N} ]/gu, ' ').trim()
        if (!literal) throw error
        const fallback = await supabase.from('tools').select('*').eq('approved', true)
          .or(['name', 'description', 'long_description']
            .map(field => `${field}.ilike.%${literal}%`).join(','))
          .limit(count)
        if (fallback.error) throw fallback.error
        return (fallback.data ?? []).filter(matches)
      }
      return (data ?? []).filter(matches)
    }
    const method = semantic ? 'keyword-fallback' : 'keyword'
    const normalized = query.trim().replace(/[-_]+/g, ' ')
    const exact = (tool: Tool) => tool.slug.toLowerCase() === query.trim().toLowerCase() ||
      tool.name.toLowerCase() === normalized.toLowerCase()
    const strict = await keywords(normalized, Math.max(50, limit))
    if (strict.length) {
      strict.sort((a, b) => Number(exact(b)) - Number(exact(a)))
      return respond(strict.slice(0, limit), method)
    }

    return respond([], method)
  } catch {
    return NextResponse.json({ error: 'Search unavailable' }, { status: 503 })
  }
}

// GET endpoint for simple text-based search (backward compatible)
export async function GET(req: Request) {
  const { searchParams } = new URL(req.url)
  const query = searchParams.get('q')
  const limit = parseInt(searchParams.get('limit') || '10')

  if (!query?.trim()) {
    return NextResponse.json({ results: [], count: 0 })
  }

  const supabase = createServerSupabaseClient()

  // Use simple text search for GET requests
  const { data, error } = await supabase.rpc('keyword_search_tools', {
    search_query: query,
    match_count: limit,
  })

  if (error) {
    // Fallback to ilike
    const { data: fallbackData, error: fallbackError } = await supabase
      .from('tools')
      .select('*')
      .eq('approved', true)
      .or(
        `name.ilike.%${query}%,description.ilike.%${query}%,long_description.ilike.%${query}%`
      )
      .limit(limit)

    if (fallbackError) {
      return NextResponse.json(
        { error: fallbackError.message },
        { status: 500 }
      )
    }

    return NextResponse.json({ results: fallbackData || [], count: fallbackData?.length || 0 })
  }

  return NextResponse.json({ results: data || [], count: data?.length || 0 })
}
