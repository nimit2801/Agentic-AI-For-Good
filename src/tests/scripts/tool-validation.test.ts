// @vitest-environment node
import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import fs from 'fs'
import os from 'os'
import path from 'path'
import {
  checkFocus,
  checkToolPath,
  checkUrlLiveness,
  findDuplicates,
  getSlugFromPath,
  normalizeName,
  normalizeUrl,
  parseToolContent,
  validateToolFile,
  loadCatalogIndex,
  type CatalogEntry,
  type FetchLike,
} from '../../../scripts/lib/tool-validation'

const VALID_YAML = `
name: Example Agent
description: An example agent framework that runs tool-calling agents in production.
github_url: https://github.com/example/example-agent
website_url: https://example.dev/
category: Agents
tags: [agents, python]
pricing: free
is_open_source: true
problem_solved: |
  Teams wire agents together by hand and lose track of state. This keeps the state in one place.
use_cases:
  - Build an agent that triages support tickets.
  - Orchestrate several agents on one task.
  - Replay a failed agent run step by step.
`

function yamlWith(overrides: Record<string, string | null>): string {
  // Replace or remove top-level single-line keys of VALID_YAML.
  const out: string[] = []
  let skipping = false
  for (const l of VALID_YAML.trim().split('\n')) {
    const key = l.match(/^([a-z_]+):/)?.[1]
    if (key) skipping = key in overrides
    // Drop the key and any indented block that belongs to it.
    if (!skipping) out.push(l)
  }
  for (const [k, v] of Object.entries(overrides)) if (v !== null) out.push(`${k}: ${v}`)
  return out.join('\n')
}

describe('parseToolContent (schema)', () => {
  it('accepts a complete valid tool', () => {
    const r = parseToolContent(VALID_YAML)
    expect(r.ok).toBe(true)
  })

  it('applies defaults for pricing and is_open_source', () => {
    const r = parseToolContent(yamlWith({ pricing: null, is_open_source: null }))
    expect(r.ok && r.tool.pricing).toBe('free')
    expect(r.ok && r.tool.is_open_source).toBe(false)
  })

  it('rejects malformed YAML', () => {
    const r = parseToolContent('name: [unclosed')
    expect(r.ok).toBe(false)
    expect(!r.ok && r.errors[0]).toMatch(/Failed to parse YAML/)
  })

  it('rejects problem_solved shorter than 50 characters', () => {
    const r = parseToolContent(yamlWith({ problem_solved: 'too short' }).replace(/\nuse_cases/, '\nuse_cases'))
    expect(r.ok).toBe(false)
    expect(!r.ok && r.errors.join('\n')).toMatch(/problem_solved/)
  })

  it('rejects a missing problem_solved', () => {
    const r = parseToolContent(
      VALID_YAML.replace(/problem_solved: \|\n {2}.*\n/, ''),
    )
    expect(r.ok).toBe(false)
    expect(!r.ok && r.errors.join('\n')).toMatch(/problem_solved/)
  })

  it('rejects fewer than 3 use cases', () => {
    const r = parseToolContent(VALID_YAML.replace(/ {2}- Replay a failed agent run step by step\.\n/, ''))
    expect(r.ok).toBe(false)
    expect(!r.ok && r.errors.join('\n')).toMatch(/At least 3 use cases/)
  })

  it('rejects use cases shorter than 10 characters', () => {
    const r = parseToolContent(VALID_YAML.replace('Build an agent that triages support tickets.', 'Short'))
    expect(r.ok).toBe(false)
  })

  it('requires github_url or website_url', () => {
    const r = parseToolContent(yamlWith({ github_url: null, website_url: null }))
    expect(r.ok).toBe(false)
    expect(!r.ok && r.errors.join('\n')).toMatch(/github_url or website_url/)
  })

  it('accepts a tool with only website_url', () => {
    expect(parseToolContent(yamlWith({ github_url: null })).ok).toBe(true)
  })

  it('rejects an invalid category', () => {
    const r = parseToolContent(yamlWith({ category: 'Gadgets' }))
    expect(r.ok).toBe(false)
    expect(!r.ok && r.errors.join('\n')).toMatch(/category/)
  })

  it('rejects an invalid pricing value', () => {
    expect(parseToolContent(yamlWith({ pricing: 'enterprise' })).ok).toBe(false)
  })

  it('rejects a description under 20 characters', () => {
    expect(parseToolContent(yamlWith({ description: 'Tiny' })).ok).toBe(false)
  })

  it('rejects a malformed url', () => {
    expect(parseToolContent(yamlWith({ website_url: 'not a url' })).ok).toBe(false)
  })

  it('rejects a tagline over 100 characters', () => {
    expect(parseToolContent(yamlWith({ tagline: 'x'.repeat(101) })).ok).toBe(false)
  })
})

describe('checkToolPath', () => {
  it('accepts tools/<category>/<slug>.yaml', () => {
    expect(checkToolPath('tools/agents/orkas.yaml')).toBeNull()
  })
  it('rejects files outside tools/', () => {
    expect(checkToolPath('docs/orkas.yaml')).toMatch(/inside tools\//)
  })
  it('rejects .yml files', () => {
    expect(checkToolPath('tools/agents/orkas.yml')).toMatch(/\.yaml/)
  })
  it('derives the slug from the file name', () => {
    expect(getSlugFromPath('tools/agents/orkas.yaml')).toBe('orkas')
  })
})

describe('normalizers', () => {
  it('treats URL variants as equal', () => {
    const variants = [
      'https://github.com/Org/Repo',
      'https://github.com/org/repo/',
      'https://www.github.com/org/repo.git',
      'http://github.com/ORG/REPO',
    ]
    expect(new Set(variants.map(normalizeUrl)).size).toBe(1)
  })
  it('keeps different repos apart', () => {
    expect(normalizeUrl('https://github.com/a/b')).not.toBe(normalizeUrl('https://github.com/a/c'))
  })
  it('normalizes names by case and whitespace', () => {
    expect(normalizeName('  Hugging   Face Hub ')).toBe('hugging face hub')
  })
})

describe('findDuplicates', () => {
  const catalog: CatalogEntry[] = [
    { file: 'tools/agents/orkas.yaml', slug: 'orkas', name: 'Orkas', githubUrl: 'https://github.com/orkas/orkas' },
    { file: 'tools/llm/openai.yaml', slug: 'openai', name: 'OpenAI' },
  ]

  it('returns nothing for a unique tool', () => {
    expect(findDuplicates('tools/agents/new.yaml', { name: 'New', github_url: 'https://github.com/x/y' }, catalog)).toEqual([])
  })

  it('flags the same name regardless of case', () => {
    const d = findDuplicates('tools/agents/other.yaml', { name: 'ORKAS' }, catalog)
    expect(d.join()).toMatch(/same name/)
  })

  it('flags the same github_url even with trailing slash or .git', () => {
    const d = findDuplicates('tools/agents/other.yaml', { name: 'Different', github_url: 'https://github.com/orkas/orkas.git' }, catalog)
    expect(d.join()).toMatch(/same github_url/)
  })

  it('flags the same slug in another category folder', () => {
    const d = findDuplicates('tools/other/openai.yaml', { name: 'Totally Different' }, catalog)
    expect(d.join()).toMatch(/same slug "openai"/)
  })

  it('does not flag a file against itself', () => {
    expect(findDuplicates('tools/agents/orkas.yaml', { name: 'Orkas', github_url: 'https://github.com/orkas/orkas' }, catalog)).toEqual([])
  })

  it('does not flag a tool that only has no github_url', () => {
    expect(findDuplicates('tools/agents/z.yaml', { name: 'Z' }, catalog)).toEqual([])
  })
})

describe('checkFocus (warnings only)', () => {
  const base = {
    name: 'Thing',
    description: 'Does a thing.',
    problem_solved: 'Solves a problem.',
    use_cases: ['Do a thing', 'Do another thing', 'Do a third thing'],
    tags: [] as string[],
  }

  it('warns on category Other', () => {
    expect(checkFocus({ ...base, category: 'Other', description: 'An agent runtime.' }).join()).toMatch(/category is "Other"/)
  })

  it('warns when there is no agentic or AI-for-good signal', () => {
    const w = checkFocus({ ...base, category: 'Dev Tools', description: 'Generates still images in a browser.' })
    expect(w.join()).toMatch(/no agentic or AI-for-good signal/)
  })

  it('does not warn for an Agents tool', () => {
    expect(checkFocus({ ...base, category: 'Agents' })).toEqual([])
  })

  it('recognises agent tooling outside the Agents category', () => {
    expect(checkFocus({ ...base, category: 'Dev Tools', description: 'An MCP server for browsers.' })).toEqual([])
    expect(checkFocus({ ...base, category: 'Monitoring', tags: ['multi-agent'] })).toEqual([])
  })

  it('recognises AI-for-good use cases', () => {
    expect(checkFocus({ ...base, category: 'Data', problem_solved: 'Helps nonprofit teams map disaster response.' })).toEqual([])
  })

  it('warns when category is missing', () => {
    expect(checkFocus({ ...base, description: 'An agent thing.' }).join()).toMatch(/no category set/)
  })

  it('flags the H3Img-style listing (Other, image generator)', () => {
    const w = checkFocus({
      name: 'H3Img',
      description: 'An independent browser studio that generates still images and edits photos.',
      problem_solved: 'Creators can generate an image without downloading model weights.',
      use_cases: ['Turn a product cutout into a lifestyle photo.', 'Generate a character turnaround sheet.', 'Turn a portrait into a thumbnail.'],
      tags: ['image-generation', 'photo-editing'],
      category: 'Other',
    })
    expect(w).toHaveLength(2)
  })
})

describe('checkUrlLiveness (warnings only)', () => {
  const tool = { github_url: 'https://github.com/a/b', website_url: 'https://a.dev/' }
  const respond = (status: number): FetchLike => async () => ({ status })

  it('has no warnings when every URL responds 200', async () => {
    expect(await checkUrlLiveness(tool, respond(200))).toEqual([])
  })

  it('warns on a 404', async () => {
    const w = await checkUrlLiveness(tool, respond(404))
    expect(w).toHaveLength(2)
    expect(w[0]).toMatch(/HTTP 404/)
    expect(w[0]).toMatch(/will not fail the PR/)
  })

  it('warns on a 500', async () => {
    expect((await checkUrlLiveness({ website_url: 'https://a.dev/' }, respond(500)))[0]).toMatch(/HTTP 500/)
  })

  it('does not warn on bot-blocking statuses (401, 403, 429, 999)', async () => {
    for (const s of [401, 403, 429, 999]) {
      expect(await checkUrlLiveness(tool, respond(s))).toEqual([])
    }
  })

  it('warns when the request throws (DNS failure, refused connection)', async () => {
    const failing: FetchLike = async () => {
      throw new Error('getaddrinfo ENOTFOUND a.dev')
    }
    const w = await checkUrlLiveness({ website_url: 'https://a.dev/' }, failing)
    expect(w[0]).toMatch(/did not respond \(getaddrinfo ENOTFOUND/)
  })

  it('warns on a timeout instead of hanging', async () => {
    const hanging: FetchLike = (_url, init) =>
      new Promise((_resolve, reject) => {
        init.signal.addEventListener('abort', () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' })))
      })
    const w = await checkUrlLiveness({ website_url: 'https://slow.dev/' }, hanging, 20)
    expect(w[0]).toMatch(/timed out after 20ms/)
  })

  it('retries with GET when HEAD is rejected', async () => {
    const methods: string[] = []
    const headBroken: FetchLike = async (_url, init) => {
      methods.push(init.method)
      return { status: init.method === 'HEAD' ? 405 : 200 }
    }
    expect(await checkUrlLiveness({ website_url: 'https://a.dev/' }, headBroken)).toEqual([])
    expect(methods).toEqual(['HEAD', 'GET'])
  })

  it('checks docs_url too and skips missing URLs', async () => {
    const seen: string[] = []
    const spy: FetchLike = async (url) => {
      seen.push(url)
      return { status: 200 }
    }
    await checkUrlLiveness({ docs_url: 'https://docs.a.dev/' }, spy)
    expect(seen).toEqual(['https://docs.a.dev/'])
  })
})

describe('validateToolFile (integration on a throwaway catalog)', () => {
  let root: string
  const write = (rel: string, content: string) => {
    const full = path.join(root, rel)
    fs.mkdirSync(path.dirname(full), { recursive: true })
    fs.writeFileSync(full, content)
  }

  beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'aaifg-catalog-'))
  })
  afterEach(() => {
    fs.rmSync(root, { recursive: true, force: true })
  })

  it('passes a valid unique tool with no warnings', async () => {
    write('tools/agents/example.yaml', VALID_YAML)
    const r = await validateToolFile('tools/agents/example.yaml', { repoRoot: root, catalog: loadCatalogIndex(root) })
    expect(r).toEqual({ errors: [], warnings: [] })
  })

  it('fails a new tool that duplicates an existing name', async () => {
    write('tools/agents/example.yaml', VALID_YAML)
    write('tools/agents/example-copy.yaml', VALID_YAML.replace('github.com/example/example-agent', 'github.com/other/other'))
    const r = await validateToolFile('tools/agents/example-copy.yaml', { repoRoot: root, catalog: loadCatalogIndex(root) })
    expect(r.errors.join()).toMatch(/Duplicate tool: same name/)
  })

  it('fails a new tool that duplicates an existing github_url', async () => {
    write('tools/agents/example.yaml', VALID_YAML)
    write('tools/agents/renamed.yaml', VALID_YAML.replace('name: Example Agent', 'name: Renamed Agent'))
    const r = await validateToolFile('tools/agents/renamed.yaml', { repoRoot: root, catalog: loadCatalogIndex(root) })
    expect(r.errors.join()).toMatch(/same github_url/)
  })

  it('only warns when a modified (not added) file already duplicated another', async () => {
    write('tools/agents/example.yaml', VALID_YAML)
    write('tools/agents/example-copy.yaml', VALID_YAML)
    const r = await validateToolFile('tools/agents/example-copy.yaml', {
      repoRoot: root,
      catalog: loadCatalogIndex(root),
      addedFiles: new Set(),
    })
    expect(r.errors).toEqual([])
    expect(r.warnings.join()).toMatch(/Existing duplicate/)
  })

  it('reports schema errors and stops before duplicate checks', async () => {
    write('tools/agents/bad.yaml', 'name: Bad\n')
    const r = await validateToolFile('tools/agents/bad.yaml', { repoRoot: root, catalog: loadCatalogIndex(root) })
    expect(r.errors.length).toBeGreaterThan(0)
    expect(r.warnings).toEqual([])
  })

  it('reports a missing file as an error', async () => {
    const r = await validateToolFile('tools/agents/ghost.yaml', { repoRoot: root, catalog: [] })
    expect(r.errors[0]).toMatch(/File not found/)
  })

  it('never turns a dead link into an error', async () => {
    write('tools/agents/example.yaml', VALID_YAML)
    const dead: FetchLike = async () => ({ status: 404 })
    const r = await validateToolFile('tools/agents/example.yaml', {
      repoRoot: root,
      catalog: loadCatalogIndex(root),
      fetchImpl: dead,
    })
    expect(r.errors).toEqual([])
    expect(r.warnings.join()).toMatch(/HTTP 404/)
  })

  it('never turns a throwing fetch into an error', async () => {
    write('tools/agents/example.yaml', VALID_YAML)
    const boom: FetchLike = async () => {
      throw new Error('network down')
    }
    const r = await validateToolFile('tools/agents/example.yaml', { repoRoot: root, catalog: loadCatalogIndex(root), fetchImpl: boom })
    expect(r.errors).toEqual([])
    expect(r.warnings.join()).toMatch(/network down/)
  })

  it('loadCatalogIndex indexes names, slugs and github urls', () => {
    write('tools/agents/example.yaml', VALID_YAML)
    write('tools/other/broken.yaml', 'name: [oops')
    const idx = loadCatalogIndex(root)
    expect(idx.find((e) => e.slug === 'example')).toMatchObject({
      file: 'tools/agents/example.yaml',
      name: 'Example Agent',
      githubUrl: 'https://github.com/example/example-agent',
    })
    expect(idx.find((e) => e.slug === 'broken')).toMatchObject({ file: 'tools/other/broken.yaml' })
  })
})
