import { ImageResponse } from 'next/og'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'

export const NEWSLETTER_OG_SIZE = { width: 1200, height: 630 }
export const NEWSLETTER_OG_CONTENT_TYPE = 'image/png'
export const NEWSLETTER_OG_ALT = 'Agentic AI For Good newsletter'

async function logoDataUrl(): Promise<string | null> {
  try {
    const bytes = await readFile(join(process.cwd(), 'public/images/logos/Leaf Logo no bg.png'))
    return `data:image/png;base64,${bytes.toString('base64')}`
  } catch {
    return null
  }
}

export async function newsletterOgImage(opts: {
  title: string
  subtitle?: string
}): Promise<ImageResponse> {
  const logo = await logoDataUrl()
  const title = opts.title
  const subtitle = opts.subtitle ?? 'Agentic AI For Good'

  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          backgroundColor: '#1A1A1A',
          padding: '64px 72px',
          fontFamily: 'Inter, system-ui, sans-serif',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
          {logo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={logo} width={64} height={64} alt="" />
          ) : (
            <div
              style={{
                width: 64,
                height: 64,
                borderRadius: 32,
                backgroundColor: '#D4754E',
              }}
            />
          )}
          <div
            style={{
              display: 'flex',
              fontSize: 22,
              letterSpacing: '0.14em',
              textTransform: 'uppercase',
              color: '#F5F1EB',
              fontWeight: 600,
            }}
          >
            Agentic AI For Good
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          <div
            style={{
              display: 'flex',
              width: 96,
              height: 6,
              backgroundColor: '#D4754E',
              borderRadius: 4,
            }}
          />
          <div
            style={{
              display: 'flex',
              fontSize: title.length > 48 ? 56 : 68,
              fontWeight: 800,
              lineHeight: 1.05,
              letterSpacing: '-0.03em',
              color: '#F5F1EB',
              maxWidth: 1040,
            }}
          >
            {title}
          </div>
          <div
            style={{
              display: 'flex',
              fontSize: 28,
              color: '#C4B8AE',
              maxWidth: 900,
              lineHeight: 1.35,
            }}
          >
            {subtitle}
          </div>
        </div>
      </div>
    ),
    { ...NEWSLETTER_OG_SIZE },
  )
}
