// @vitest-environment node
import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import { spawnSync } from 'child_process'
import fs from 'fs'
import os from 'os'
import path from 'path'

const repoRoot = path.resolve(__dirname, '../../..')
const tsx = path.join(repoRoot, 'node_modules/.bin/tsx')
const cli = path.join(repoRoot, 'scripts/validate-tool.ts')

const YAML = (name: string, gh: string, category = 'Agents') => `
name: ${name}
description: A sample agent framework used by the validator CLI tests.
github_url: ${gh}
category: ${category}
problem_solved: Teams wire agents together by hand and lose track of state across runs.
use_cases:
  - Build an agent that triages support tickets.
  - Orchestrate several agents on one task.
  - Replay a failed agent run step by step.
`

let root: string

function run(args: string[], env: Record<string, string> = {}) {
  const r = spawnSync(tsx, [cli, ...args], {
    cwd: repoRoot,
    encoding: 'utf-8',
    env: { ...process.env, VALIDATE_REPO_ROOT: root, SKIP_URL_CHECK: '1', GITHUB_ACTIONS: '', ...env },
  })
  return { code: r.status, out: r.stdout + r.stderr }
}

beforeAll(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'aaifg-cli-'))
  const write = (rel: string, c: string) => {
    fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true })
    fs.writeFileSync(path.join(root, rel), c)
  }
  write('tools/agents/alpha.yaml', YAML('Alpha', 'https://github.com/x/alpha'))
  write('tools/agents/alpha-two.yaml', YAML('Alpha', 'https://github.com/x/alpha'))
  write('tools/other/gamma.yaml', YAML('Gamma', 'https://github.com/x/gamma', 'Other'))
  write('tools/agents/bad.yaml', 'name: Bad\n')
})

afterAll(() => {
  fs.rmSync(root, { recursive: true, force: true })
})

describe('scripts/validate-tool.ts CLI', () => {
  it('exits 0 and says so when there are no files', () => {
    const r = run([], { CHANGED_FILES: '' })
    expect(r.code).toBe(0)
    expect(r.out).toMatch(/No tool YAML files to validate/)
  })

  it('ignores non-tool files in CHANGED_FILES', () => {
    const r = run([], { CHANGED_FILES: 'README.md\nsrc/app/page.tsx' })
    expect(r.code).toBe(0)
    expect(r.out).toMatch(/No tool YAML files/)
  })

  it('exits 0 for a valid unique tool', () => {
    const r = run([], { CHANGED_FILES: 'tools/other/gamma.yaml' })
    expect(r.code).toBe(0)
    expect(r.out).toMatch(/All tools valid/)
  })

  it('prints focus warnings but still exits 0', () => {
    const r = run(['tools/other/gamma.yaml'])
    expect(r.code).toBe(0)
    expect(r.out).toMatch(/category is "Other"/)
    expect(r.out).toMatch(/not blocking/)
  })

  it('exits 1 on a schema error', () => {
    const r = run(['tools/agents/bad.yaml'])
    expect(r.code).toBe(1)
    expect(r.out).toMatch(/problem_solved/)
  })

  it('exits 1 on a duplicate of an existing tool', () => {
    const r = run(['tools/agents/alpha-two.yaml'])
    expect(r.code).toBe(1)
    expect(r.out).toMatch(/Duplicate tool/)
  })

  it('downgrades duplicates to warnings for files listed as modified, not added', () => {
    const r = run([], { CHANGED_FILES: 'tools/agents/alpha-two.yaml', ADDED_FILES: '' })
    expect(r.code).toBe(0)
    expect(r.out).toMatch(/Existing duplicate/)
  })

  it('fails when any one of several files is invalid', () => {
    const r = run(['tools/other/gamma.yaml', 'tools/agents/bad.yaml'])
    expect(r.code).toBe(1)
  })

  it('emits GitHub annotations when running in Actions', () => {
    const r = run(['tools/agents/bad.yaml', 'tools/other/gamma.yaml'], { GITHUB_ACTIONS: 'true' })
    expect(r.out).toMatch(/::error file=tools\/agents\/bad\.yaml::/)
    expect(r.out).toMatch(/::warning file=tools\/other\/gamma\.yaml::/)
  })

  it('rejects a file outside tools/', () => {
    const r = run(['docs/x.yaml'])
    expect(r.code).toBe(1)
    expect(r.out).toMatch(/inside tools\//)
  })
})
