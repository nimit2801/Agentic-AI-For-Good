/**
 * Non-public source for a future welcome email.
 * These four tool spotlights used to be public newsletter issues.
 * Do not import this module from public newsletter routes or sitemap code.
 */
export interface SpotlightSource {
  date: string
  name: string
  slug: string
  category: string
  pricing: string
  is_open_source: boolean
  tagline: string
  description: string
  install_command: string
}

export const NEWSLETTER_SPOTLIGHTS: SpotlightSource[] = [
  {
    date: '2026-11-12',
    name: 'Hermes Agent',
    slug: 'hermes-agent',
    category: 'Agents',
    pricing: 'free',
    is_open_source: true,
    tagline: 'A self-improving autonomous agent with memory, skills, and multi-platform chat.',
    description:
      'Open-source autonomous AI agent by Nous Research that runs in the CLI or messaging apps, uses tools across terminals and browsers, remembers past work, creates reusable skills, and delegates work to subagents.',
    install_command:
      'curl -fsSL https://raw.githubusercontent.com/NousResearch/hermes-agent/main/scripts/install.sh | bash',
  },
  {
    date: '2026-11-26',
    name: 'AutoGPT',
    slug: 'autogpt',
    category: 'Agents',
    pricing: 'freemium',
    is_open_source: false,
    tagline: 'Build, deploy, and run AI agents',
    description:
      'AutoGPT is a platform for creating, deploying, and managing continuous AI agents that automate multi-step workflows. The repository also includes the newer AutoGPT Platform plus older AutoGPT Classic components.',
    install_command: 'curl -fsSL https://setup.agpt.co/install.sh -o install.sh && bash install.sh',
  },
  {
    date: '2026-11-19',
    name: 'n8n',
    slug: 'n8n',
    category: 'Dev Tools',
    pricing: 'freemium',
    is_open_source: true,
    tagline: 'Workflow automation with native AI for technical teams',
    description:
      'Fair-code workflow automation platform with native AI capabilities. Build visually with code flexibility, self-host or use cloud, with 400+ integrations. Create AI agent workflows using LangChain, MCP support, and human-in-the-loop controls for traceable, governable automation.',
    install_command: 'npx n8n',
  },
  {
    date: '2026-12-03',
    name: 'Firecrawl',
    slug: 'firecrawl',
    category: 'Data',
    pricing: 'freemium',
    is_open_source: true,
    tagline: 'The API to search, scrape, and interact with the web for AI',
    description:
      'Firecrawl is an open-source API that turns websites into LLM-ready markdown, structured JSON, and screenshots. It handles proxies, JavaScript rendering, rate limits, and dynamic content automatically, allowing developers to search, scrape, crawl, and interact with the web at scale without infrastructure headaches.',
    install_command: 'pip install firecrawl-py',
  },
]
