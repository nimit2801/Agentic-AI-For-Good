// Conservative matches for tasks with a reviewed agent workflow. Do not
// recommend a tool if a constraint rules it out or the task is ambiguous.
export function reviewedMatch(query: string) {
  const q = query.toLowerCase()
  if (/\b(no|not|without|avoid|except|exclude|instead|offline|only|don't|can't|cannot)\b/.test(q)) return
  const browser = /\b(browser|chrome|web|website|page|login|checkout)\b/.test(q)
  const candidates = [
    browser && /\b(slow|trace|performance|waterfall|bottleneck|devtools|lcp)\b/.test(q) &&
      'chrome-devtools-mcp',
    browser && /\b(mcp|accessibility)\b/.test(q) &&
      /\b(test|check|fill|click|navigate|verify|automate)\b/.test(q) && 'playwright-mcp',
    browser && /\b(cli|shell|terminal)\b/.test(q) &&
      /\b(snapshot|browse|click|automate|inspect|test|check)\b/.test(q) && 'agent-browser',
    /\b(docs|documentation|api examples)\b/.test(q) &&
      /\b(version|versions|library|package|framework|sdk)\b/.test(q) &&
      /\b(get|find|fetch|lookup|check|current|latest|look up)\b/.test(q) && 'context7',
    /\b(ios|xcode|iphone|swift|macos)\b/.test(q) &&
      /\b(simulator|simulators|xcode)\b/.test(q) && /\b(run|build|test|debug)\b/.test(q) &&
      'mobilebuildmcp',
    /\b(dependency graph|call graph|knowledge graph|dependencies)\b/.test(q) &&
      /\b(codebase|repo|repository|source code)\b/.test(q) && 'graphify',
    /\b(pptx|xlsx|docx|powerpoint|excel)\b/.test(q) &&
      /\b(cli|terminal|command line)\b/.test(q) &&
      /\b(inspect|read|check|outline|extract)\b/.test(q) && 'officecli',
  ].filter(Boolean)
  return candidates.length === 1 ? candidates[0] : undefined
}
