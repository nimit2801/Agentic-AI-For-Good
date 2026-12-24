// @vitest-environment node
import { expect, it, vi } from 'vitest'
import { POST } from '@/app/api/mcp/route'

vi.mock('@/lib/posthog-server', () => ({
  getPostHogClient: () => ({ capture: vi.fn(), shutdown: async () => {} }),
}))

it('reports a failed search as an MCP error instead of an empty catalog', async () => {
  const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
    Response.json({ error: 'private details' }, { status: 503 })
  )
  const logger = vi.spyOn(console, 'error').mockImplementation(() => {})
  try {
    const response = await POST(new Request('https://example.org/api/mcp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' },
      body: JSON.stringify({
        jsonrpc: '2.0', id: 1, method: 'tools/call',
        params: { name: 'search_tools', arguments: { query: 'Playwright MCP' } },
      }),
    }))
    const stream = await response.text()
    expect(stream).toContain('"isError":true')
    expect(stream).toContain('temporarily unavailable')
    expect(stream).not.toContain('No tools found')
    expect(stream).not.toContain('private details')
  } finally {
    fetchMock.mockRestore()
    logger.mockRestore()
  }
})
