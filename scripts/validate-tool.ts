/**
 * Validates tool YAML files: schema (errors), duplicates (errors for new files),
 * focus and URL liveness (warnings only).
 *
 * Usage:
 *   tsx scripts/validate-tool.ts tools/agents/crewai.yaml [...]
 *   CHANGED_FILES=$'tools/a.yaml\ntools/b.yaml' tsx scripts/validate-tool.ts
 *
 * Environment:
 *   CHANGED_FILES    newline-separated tool files to validate (used when no args are given)
 *   ADDED_FILES      newline-separated subset of CHANGED_FILES that are new. Duplicates are
 *                    errors only for these. Default: every checked file counts as new.
 *   SKIP_URL_CHECK=1 skip the (non-blocking) URL liveness warnings
 *   VALIDATE_REPO_ROOT  repo root to read tools/ from (tests only)
 *
 * Exit code is 1 only when there are errors. Warnings never fail the run.
 */
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import {
  getSlugFromPath,
  loadCatalogIndex,
  validateToolFile,
  type CheckResult,
  type FetchLike,
} from './lib/tool-validation'

// VALIDATE_REPO_ROOT lets the CLI tests point at a throwaway catalog.
const repoRoot = process.env.VALIDATE_REPO_ROOT ?? path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

function splitLines(value: string | undefined): string[] {
  return (value ?? '')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
}

const isToolFile = (f: string) => f.endsWith('.yaml') && f.includes('tools/')

const args = process.argv.slice(2)
const filesToValidate = args.length > 0 ? args : splitLines(process.env.CHANGED_FILES).filter(isToolFile)
const addedFiles = process.env.ADDED_FILES !== undefined ? new Set(splitLines(process.env.ADDED_FILES)) : undefined

const inActions = process.env.GITHUB_ACTIONS === 'true'
// Workflow commands: values must escape %, \r and \n.
const escapeData = (s: string) => s.replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A')
const annotate = (level: 'error' | 'warning', file: string, message: string) => {
  if (inActions) console.log(`::${level} file=${file}::${escapeData(message)}`)
}

async function main() {
  if (filesToValidate.length === 0) {
    console.log('No tool YAML files to validate.')
    return 0
  }

  const catalog = loadCatalogIndex(repoRoot)
  const fetchImpl = process.env.SKIP_URL_CHECK === '1' ? undefined : (fetch as unknown as FetchLike)

  // Small pool so a PR touching many files does not wait on one slow site at a time.
  const results = new Map<string, CheckResult>()
  const queue = [...filesToValidate]
  const worker = async () => {
    for (let file = queue.shift(); file; file = queue.shift()) {
      results.set(file, await validateToolFile(file, { repoRoot, catalog, addedFiles, fetchImpl }))
    }
  }
  await Promise.all(Array.from({ length: Math.min(5, queue.length) }, worker))

  let failed = false
  let warningCount = 0
  const summary: string[] = []
  for (const file of filesToValidate) {
    const { errors, warnings } = results.get(file)!
    const slug = getSlugFromPath(file)
    if (errors.length === 0) {
      console.log(`✅ ${slug} valid${warnings.length ? ` (${warnings.length} warning${warnings.length > 1 ? 's' : ''})` : ''}`)
    } else {
      failed = true
      console.error(`❌ ${slug} ${errors.length} error(s):`)
      for (const err of errors) {
        console.error(`   • ${err}`)
        annotate('error', file, err)
      }
    }
    for (const w of warnings) {
      warningCount++
      console.warn(`   ⚠️  ${w}`)
      annotate('warning', file, w)
    }
    summary.push(`| \`${file}\` | ${errors.length ? '❌ ' + errors.length + ' error(s)' : '✅ valid'} | ${warnings.length} |`)
  }

  if (process.env.GITHUB_STEP_SUMMARY) {
    const header = '### Tool YAML validation\n\n| File | Result | Warnings |\n|---|---|---|\n'
    fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, header + summary.join('\n') + '\n')
  }

  if (failed) {
    console.error('\nValidation failed. Fix the errors above and try again.')
    return 1
  }
  console.log(`\nAll tools valid ✓${warningCount ? ` (${warningCount} warning${warningCount > 1 ? 's' : ''}, not blocking)` : ''}`)
  return 0
}

main().then(
  (code) => process.exit(code),
  (err) => {
    console.error(err)
    process.exit(1)
  },
)
