import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mockSupabaseClient } from '../__mocks__/supabase'

vi.mock('@/lib/supabase-server', () => ({
  createServerSupabaseClient: vi.fn(() => mockSupabaseClient),
}))

// vi.mock factories are hoisted — use vi.hoisted to define the fn first
const { mockEmbeddingCreate } = vi.hoisted(() => ({
  mockEmbeddingCreate: vi.fn(),
}))

vi.mock('openai', () => {
  class MockOpenAI {
    embeddings = { create: mockEmbeddingCreate }
    constructor(_opts: unknown) {}
  }
  return { default: MockOpenAI }
})

import { POST, GET } from '@/app/api/tools/search/route'

const mockTool = (overrides = {}) => ({
  id: 'tool-1',
  slug: 'langchain',
  name: 'LangChain',
  description: 'Framework for LLM apps',
  category: 'Agents',
  pricing: 'free',
  approved: true,
  ...overrides,
})

describe('POST /api/tools/search', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    process.env.OPENAI_API_KEY = 'test-key'
  })

  it('returns empty results for blank query', async () => {
    const req = new Request('http://localhost/api/tools/search', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query: '   ' }),
    })
    const res = await POST(req)
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.results).toEqual([])
    expect(body.method).toBe('none')
    expect(mockEmbeddingCreate).not.toHaveBeenCalled()
  })

  it('performs semantic search and returns results', async () => {
    const tools = [mockTool()]
    mockEmbeddingCreate.mockResolvedValueOnce({
      data: [{ embedding: Array(1536).fill(0.1) }],
    })
    mockSupabaseClient.from = vi.fn()
    const rpcMock = vi.fn().mockResolvedValue({ data: tools, error: null })
    mockSupabaseClient.rpc = rpcMock

    const req = new Request('http://localhost/api/tools/search', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query: 'build a RAG pipeline', useSemantic: true, threshold: 0.2 }),
    })
    const res = await POST(req)
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.method).toBe('semantic')
    expect(body.results).toHaveLength(1)
    expect(body.results[0].name).toBe('LangChain')
  })

  it('falls back to keyword search when OpenAI key is missing', async () => {
    delete process.env.OPENAI_API_KEY
    const tools = [mockTool()]
    const rpcMock = vi.fn().mockResolvedValue({ data: tools, error: null })
    mockSupabaseClient.rpc = rpcMock

    const req = new Request('http://localhost/api/tools/search', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query: 'langchain', useSemantic: true }),
    })
    const res = await POST(req)
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.method).toBe('keyword')
    expect(mockEmbeddingCreate).not.toHaveBeenCalled()
  })

  it('falls back to keyword search when useSemantic=false', async () => {
    const tools = [mockTool()]
    const rpcMock = vi.fn().mockResolvedValue({ data: tools, error: null })
    mockSupabaseClient.rpc = rpcMock

    const req = new Request('http://localhost/api/tools/search', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query: 'langchain', useSemantic: false }),
    })
    const res = await POST(req)
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.method).toBe('keyword')
    expect(mockEmbeddingCreate).not.toHaveBeenCalled()
  })

  it('passes threshold and limit to semantic search RPC', async () => {
    mockEmbeddingCreate.mockResolvedValueOnce({
      data: [{ embedding: Array(1536).fill(0.1) }],
    })
    const rpcMock = vi.fn().mockResolvedValue({ data: [], error: null })
    mockSupabaseClient.rpc = rpcMock

    const req = new Request('http://localhost/api/tools/search', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query: 'vector database', threshold: 0.3, limit: 20 }),
    })
    await POST(req)

    expect(rpcMock).toHaveBeenCalledWith('search_tools', expect.objectContaining({
      match_threshold: 0.3,
      match_count: 20,
    }))
  })
})

describe('resilient POST search', () => {
  const search = (query: string, options = {}) => POST(new Request('http://localhost/api/tools/search', {
    method: 'POST', body: JSON.stringify({ query, ...options }),
  }))

  beforeEach(() => {
    process.env.OPENAI_API_KEY = 'test-key'
  })

  it('uses keyword matches after an embedding failure and respects filters', async () => {
    mockEmbeddingCreate.mockRejectedValueOnce(new Error('provider quota'))
    const hit = mockTool({ tags: ['cli'] })
    mockSupabaseClient.rpc = vi.fn().mockResolvedValue({ data: [hit,
      mockTool({ tags: ['cli'], category: 'Other' }), mockTool({ tags: ['mcp'] })] })
    const result = await search('LangChain', { category: 'Agents', tags: ['cli'] })
    expect(await result.json()).toEqual({ method: 'keyword-fallback', count: 1, results: [hit] })
  })

  it('looks beyond empty vectors and prioritizes a matching slug', async () => {
    mockEmbeddingCreate.mockResolvedValueOnce({ data: [{ embedding: [1] }] })
    const hit = mockTool({ name: 'Agent Browser', slug: 'agent-browser' })
    const rpc = vi.fn().mockResolvedValueOnce({ data: [] }).mockResolvedValueOnce({ data: [mockTool(), hit] })
    mockSupabaseClient.rpc = rpc
    const result = await search('agent-browser', { limit: 1 })
    expect((await result.json()).results).toEqual([hit])
    expect(rpc).toHaveBeenLastCalledWith('keyword_search_tools', expect.objectContaining({ search_query: 'agent browser' }))
  })

  it.each([
    ['Test a login form through the browser using MCP', 'playwright-mcp'],
    ['Use Codex to inspect a slow page in Chrome and find the network bottleneck', 'chrome-devtools-mcp'],
    ['Get version-specific library documentation in Claude Code', 'context7'],
    ['Build and test an iOS app on a simulator', 'mobilebuildmcp'],
    ['Inspect an Excel file from the terminal', 'officecli'],
    ['Map dependencies in this repo', 'graphify'],
    ['Take a browser snapshot via CLI', 'agent-browser'],
  ])('prioritizes an approved match for %s', async (query, slug) => {
    const hit = mockTool({ slug })
    const chain = { select: vi.fn().mockReturnThis(), eq: vi.fn().mockReturnThis(),
      limit: vi.fn().mockResolvedValue({ data: [hit] }) }
    mockSupabaseClient.rpc = vi.fn().mockResolvedValue({ data: [] })
    mockSupabaseClient.from = vi.fn().mockReturnValue(chain)
    const result = await search(query, { useSemantic: false })
    expect(await result.json()).toEqual({ method: 'reviewed', count: 1, results: [hit] })
    expect(chain.eq).toHaveBeenCalledWith('approved', true)
    expect(chain.eq).toHaveBeenCalledWith('slug', slug)
    expect(mockSupabaseClient.rpc).not.toHaveBeenCalled()
  })

  it.each(['test a browser without MCP', 'test a browser with CLI and MCP', 'build a weather app'])(
    'does not force a recommendation for %s', async (query) => {
      mockSupabaseClient.rpc = vi.fn().mockResolvedValue({ data: [] })
      const result = await search(query, { useSemantic: false })
      expect((await result.json()).results).toEqual([])
      expect(mockSupabaseClient.from).not.toHaveBeenCalled()
    })

  it('reports failed search without exposing upstream errors', async () => {
    mockEmbeddingCreate.mockRejectedValueOnce(new Error('provider quota'))
    mockSupabaseClient.rpc = vi.fn().mockRejectedValue(new Error('database details'))
    const result = await search('context7')
    expect(result.status).toBe(503)
    expect(await result.json()).toEqual({ error: 'Search unavailable' })
  })
})

describe('GET /api/tools/search', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('returns empty results for blank q param', async () => {
    const req = new Request('http://localhost/api/tools/search?q=')
    const res = await GET(req)
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.results).toEqual([])
  })

  it('calls keyword_search_tools RPC with query', async () => {
    const tools = [mockTool()]
    const rpcMock = vi.fn().mockResolvedValue({ data: tools, error: null })
    mockSupabaseClient.rpc = rpcMock

    const req = new Request('http://localhost/api/tools/search?q=langchain&limit=5')
    const res = await GET(req)
    expect(res.status).toBe(200)
    expect(rpcMock).toHaveBeenCalledWith('keyword_search_tools', {
      search_query: 'langchain',
      match_count: 5,
    })
  })
})
