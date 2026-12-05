import { NextResponse } from 'next/server'
import { listIssues, SITE_URL } from '@/lib/newsletter'

export const dynamic = 'force-dynamic'

export async function GET() {
  const [latest] = await listIssues()
  const dest = latest ? `${SITE_URL}/newsletter/${latest.date}` : `${SITE_URL}/newsletter`
  return NextResponse.redirect(dest, 307)
}
