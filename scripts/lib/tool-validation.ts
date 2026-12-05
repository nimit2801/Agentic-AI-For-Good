/**
 * Validation logic for tool YAML files under tools/.
 *
 * Kept free of CLI and network side effects (the fetch implementation is injected)
 * so every rule can be unit tested. The CLI lives in scripts/validate-tool.ts.
 *
 * Severity model:
 *   errors   fail the check (schema problems, duplicates of a newly added tool)
 *   warnings never fail the check (dead links, off-focus tools)
 */
import fs from 'fs'
import path from 'path'
import yaml from 'js-yaml'
import { z } from 'zod'

export const CATEGORIES = [
  'LLM',
  'Vector DB',
  'RAG',
  'Agents',
  'Fine-tuning',
  'Monitoring',
  'Data',
  'Dev Tools',
  'Other',
] as const

export const ToolSchema = z
  .object({
    name: z.string().min(1).max(100),
    description: z.string().min(20).max(500),
    problem_solved: z
      .string()
      .min(50, 'problem_solved must be at least 50 characters, be concrete about what problem this solves'),
    use_cases: z.array(z.string().min(10)).min(3, 'At least 3 use cases required'),
    github_url: z.string().url().optional(),
    website_url: z.string().url().optional(),
    docs_url: z.string().url().optional(),
    install_command: z.string().optional(),
    category: z.enum(CATEGORIES).optional(),
    tags: z.array(z.string()).optional(),
    pricing: z.enum(['free', 'freemium', 'paid']).default('free'),
    is_open_source: z.boolean().default(false),
    license: z.string().optional(),
    tagline: z.string().max(100).optional(),
  })
  .refine((data) => data.github_url || data.website_url, {
    message: 'Either github_url or website_url is required',
  })

export type Tool = z.infer<typeof ToolSchema>

export interface CheckResult {
  errors: string[]
  warnings: string[]
}

export function getSlugFromPath(filePath: string): string {
  return path.basename(filePath, '.yaml')
}

/** Lowercases, strips trailing slashes, `.git`, and a leading www. so equal URLs compare equal. */
export function normalizeUrl(raw: string): string {
  try {
    const u = new URL(raw.trim())
    const host = u.hostname.toLowerCase().replace(/^www\./, '')
    const pathname = u.pathname.replace(/\/+$/, '').replace(/\.git$/i, '')
    return `${host}${pathname}`.toLowerCase()
  } catch {
    return raw.trim().toLowerCase().replace(/\/+$/, '')
  }
}

export function normalizeName(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, ' ')
}

// ---------------------------------------------------------------------------
// Schema validation
// ---------------------------------------------------------------------------

export type ParseResult =
  | { ok: true; tool: Tool }
  | { ok: false; errors: string[] }

export function parseToolContent(content: string): ParseResult {
  let raw: unknown
  try {
    raw = yaml.load(content)
  } catch (e) {
    return { ok: false, errors: [`Failed to parse YAML: ${(e as Error).message}`] }
  }
  const result = ToolSchema.safeParse(raw)
  if (!result.success) {
    return {
      ok: false,
      errors: result.error.issues.map((issue) => `[${issue.path.join('.') || 'root'}] ${issue.message}`),
    }
  }
  return { ok: true, tool: result.data }
}

/** Path rules that do not need file contents. Returns an error message or null. */
export function checkToolPath(filePath: string): string | null {
  const normalized = filePath.replace(/\\/g, '/')
  if (!normalized.includes('/tools/') && !normalized.startsWith('tools/')) {
    return `File must be inside tools/ directory, got: ${filePath}`
  }
  if (!normalized.endsWith('.yaml')) return 'File must have .yaml extension'
  return null
}

// ---------------------------------------------------------------------------
// Duplicate detection
// ---------------------------------------------------------------------------

export interface CatalogEntry {
  /** Path relative to the repo root, forward slashes. */
  file: string
  slug: string
  name?: string
  githubUrl?: string
}

/** Reads every tools/**\/*.yaml once. Unparseable files are indexed by slug only. */
export function loadCatalogIndex(repoRoot: string): CatalogEntry[] {
  const entries: CatalogEntry[] = []
  const walk = (dir: string) => {
    for (const dirent of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, dirent.name)
      if (dirent.isDirectory()) {
        walk(full)
      } else if (dirent.name.endsWith('.yaml')) {
        const rel = path.relative(repoRoot, full).split(path.sep).join('/')
        const entry: CatalogEntry = { file: rel, slug: getSlugFromPath(rel) }
        try {
          const raw = yaml.load(fs.readFileSync(full, 'utf-8')) as Record<string, unknown> | null
          if (raw && typeof raw === 'object') {
            if (typeof raw.name === 'string') entry.name = raw.name
            if (typeof raw.github_url === 'string') entry.githubUrl = raw.github_url
          }
        } catch {
          // schema validation reports parse errors for changed files
        }
        entries.push(entry)
      }
    }
  }
  const toolsDir = path.join(repoRoot, 'tools')
  if (fs.existsSync(toolsDir)) walk(toolsDir)
  return entries
}

/**
 * Finds other catalog files that collide with `file` on slug, name, or github_url.
 * Slug matters most: sync-to-supabase upserts by slug, so a same-named file in a
 * different category folder would silently overwrite the other tool.
 */
export function findDuplicates(
  file: string,
  tool: Pick<Tool, 'name' | 'github_url'>,
  catalog: CatalogEntry[],
): string[] {
  const self = file.replace(/\\/g, '/')
  const slug = getSlugFromPath(self)
  const name = normalizeName(tool.name)
  const gh = tool.github_url ? normalizeUrl(tool.github_url) : null
  const problems: string[] = []
  for (const other of catalog) {
    if (other.file === self) continue
    if (other.slug.toLowerCase() === slug.toLowerCase()) {
      problems.push(`same slug "${slug}" as ${other.file} (the sync upserts by slug and would overwrite it)`)
    }
    if (other.name && normalizeName(other.name) === name) {
      problems.push(`same name "${tool.name}" as ${other.file}`)
    }
    if (gh && other.githubUrl && normalizeUrl(other.githubUrl) === gh) {
      problems.push(`same github_url as ${other.file}`)
    }
  }
  return problems
}

// ---------------------------------------------------------------------------
// Focus check (warning only)
// ---------------------------------------------------------------------------

const AGENTIC_PATTERNS: RegExp[] = [
  /\bagent(s|ic)?\b/i,
  /\bmcp\b/i,
  /model context protocol/i,
  /\bautonomous\b/i,
  /\btool[- ]calling\b/i,
  /\bmulti[- ]agent\b/i,
  /\borchestrat/i,
  /\bcoding assistant\b/i,
  /\bllm (app|application|framework|workflow)s?\b/i,
]

const AI_FOR_GOOD_PATTERNS: RegExp[] = [
  /ai[- ]for[- ]good/i,
  /\bnon-?profit/i,
  /\bhumanitarian/i,
  /\bclimate\b/i,
  /\baccessibility\b/i,
  /\bpublic health\b/i,
  /\bsocial good\b/i,
  /\bdisaster\b/i,
  /\bconservation\b/i,
]

/**
 * The catalog focuses on agent frameworks, agent tooling, and AI-for-good use cases.
 * This is a heuristic, so it only ever warns.
 */
export function checkFocus(tool: Pick<Tool, 'name' | 'description' | 'problem_solved' | 'tags' | 'category' | 'use_cases'>): string[] {
  const warnings: string[] = []
  if (tool.category === 'Other') {
    warnings.push(
      'category is "Other". The catalog now focuses on agent frameworks, agent tooling, and AI-for-good use cases; maintainers may decline off-focus tools.',
    )
  } else if (!tool.category) {
    warnings.push('no category set. Pick the closest of: ' + CATEGORIES.join(', ') + '.')
  }
  const haystack = [tool.name, tool.description, tool.problem_solved, ...(tool.tags ?? []), ...tool.use_cases].join('\n')
  const agentic = AGENTIC_PATTERNS.some((p) => p.test(haystack))
  const forGood = AI_FOR_GOOD_PATTERNS.some((p) => p.test(haystack))
  if (!agentic && !forGood && tool.category !== 'Agents') {
    warnings.push(
      'no agentic or AI-for-good signal found in the name, description, tags, or use cases. Explain how this is agent tooling or an AI-for-good use case.',
    )
  }
  return warnings
}

// ---------------------------------------------------------------------------
// URL liveness (warning only)
// ---------------------------------------------------------------------------

export type FetchLike = (
  url: string,
  init: { method: string; redirect: 'follow'; signal: AbortSignal; headers?: Record<string, string> },
) => Promise<{ status: number }>

/** Statuses that mean "the site is up but refuses bots" are not reported as dead. */
const INCONCLUSIVE_STATUSES = new Set([401, 403, 405, 429, 999])

async function probe(url: string, fetchImpl: FetchLike, timeoutMs: number): Promise<{ status: number } | { error: string }> {
  const attempt = async (method: 'HEAD' | 'GET') => {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), timeoutMs)
    try {
      return await fetchImpl(url, {
        method,
        redirect: 'follow',
        signal: controller.signal,
        headers: { 'user-agent': 'AgenticAIForGood-catalog-check/1.0 (+https://agenticaiforgood.com)' },
      })
    } finally {
      clearTimeout(timer)
    }
  }
  try {
    let res = await attempt('HEAD')
    // Plenty of servers mishandle HEAD, so confirm with GET before calling a link dead.
    if (res.status >= 400) res = await attempt('GET')
    return { status: res.status }
  } catch (e) {
    const err = e as Error
    return { error: err.name === 'AbortError' ? `timed out after ${timeoutMs}ms` : err.message }
  }
}

export async function checkUrlLiveness(
  tool: Pick<Tool, 'github_url' | 'website_url' | 'docs_url'>,
  fetchImpl: FetchLike,
  timeoutMs = 8000,
): Promise<string[]> {
  const warnings: string[] = []
  const urls: Array<[string, string | undefined]> = [
    ['github_url', tool.github_url],
    ['website_url', tool.website_url],
    ['docs_url', tool.docs_url],
  ]
  for (const [field, url] of urls) {
    if (!url) continue
    const result = await probe(url, fetchImpl, timeoutMs)
    if ('error' in result) {
      warnings.push(`${field} ${url} did not respond (${result.error}). Check the link; this will not fail the PR.`)
    } else if (result.status >= 400 && !INCONCLUSIVE_STATUSES.has(result.status)) {
      warnings.push(`${field} ${url} returned HTTP ${result.status}. Check the link; this will not fail the PR.`)
    }
  }
  return warnings
}

// ---------------------------------------------------------------------------
// One-file orchestration
// ---------------------------------------------------------------------------

export interface ValidateOptions {
  repoRoot: string
  catalog: CatalogEntry[]
  /**
   * Files added by the change. A duplicate is an error only for these; a modified
   * file that already shared a name or URL before the change only gets a warning,
   * so touching one half of an existing duplicate pair does not block the PR.
   * When omitted, every file is treated as new.
   */
  addedFiles?: Set<string>
  /** When set, URL liveness is checked (warnings only). */
  fetchImpl?: FetchLike
  timeoutMs?: number
}

export async function validateToolFile(filePath: string, opts: ValidateOptions): Promise<CheckResult> {
  const result: CheckResult = { errors: [], warnings: [] }

  const pathError = checkToolPath(filePath)
  if (pathError) {
    result.errors.push(pathError)
    return result
  }

  // Resolve against the repo root, or the working directory when run from scripts/.
  const rel = filePath.replace(/\\/g, '/')
  let resolved = path.resolve(opts.repoRoot, rel)
  if (!fs.existsSync(resolved)) resolved = path.resolve(filePath)
  if (!fs.existsSync(resolved)) {
    result.errors.push(`File not found: ${filePath}`)
    return result
  }

  const parsed = parseToolContent(fs.readFileSync(resolved, 'utf-8'))
  if (!parsed.ok) {
    result.errors.push(...parsed.errors)
    return result
  }

  const isNew = !opts.addedFiles || opts.addedFiles.has(rel)
  const dupes = findDuplicates(rel, parsed.tool, opts.catalog)
  for (const d of dupes) {
    if (isNew) result.errors.push(`Duplicate tool: ${d}`)
    else result.warnings.push(`Existing duplicate: ${d}`)
  }

  result.warnings.push(...checkFocus(parsed.tool))

  if (opts.fetchImpl) {
    result.warnings.push(...(await checkUrlLiveness(parsed.tool, opts.fetchImpl, opts.timeoutMs)))
  }
  return result
}
