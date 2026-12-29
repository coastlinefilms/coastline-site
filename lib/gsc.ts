import { createSign } from 'node:crypto'
import { SITE } from '@/lib/render/util'

/**
 * Google Search Console (Dec 2026).
 *
 * Google has no API that requests indexing of an ordinary page. Its Indexing API only takes job postings
 * and livestreams, and "Request indexing" is a button in the Search Console UI. What a site can do by API:
 *   - resubmit the sitemap, which tells Google the sitemap changed and should be read again (submitSitemap)
 *   - ask Google what it knows about one URL: crawled or not, indexed or not, and why (inspectUrl)
 *
 * Both need a Google Cloud service account that has been added as a user of the Search Console property.
 *   GSC_SERVICE_ACCOUNT_JSON  the service account key file, as one line of JSON
 *   GSC_SITE_URL              the property exactly as Search Console names it: "sc-domain:coastlinefilms.ca"
 *                             for a domain property, or "https://www.coastlinefilms.ca/" for a URL-prefix one
 * With either one missing, every call here answers { ok: true, skipped: 'not configured' } and does nothing.
 */

export type GscResult = { ok: boolean; status: number; skipped?: string; error?: string }
export type GscInspection = GscResult & {
  verdict?: string
  coverage?: string
  indexing?: string
  lastCrawl?: string
  googleCanonical?: string
  robots?: string
  fetch?: string
}

const SCOPE = 'https://www.googleapis.com/auth/webmasters'
const b64url = (b: Buffer | string) => Buffer.from(b).toString('base64url')

function config(): { email: string; key: string; site: string } | null {
  const raw = process.env.GSC_SERVICE_ACCOUNT_JSON
  const site = process.env.GSC_SITE_URL
  if (!raw || !site) return null
  try {
    const j = JSON.parse(raw) as { client_email?: string; private_key?: string }
    if (!j.client_email || !j.private_key) return null
    return { email: j.client_email, key: j.private_key.replace(/\\n/g, '\n'), site }
  } catch {
    return null
  }
}

let cached: { token: string; exp: number } | null = null

async function accessToken(c: { email: string; key: string }): Promise<string> {
  const now = Math.floor(Date.now() / 1000)
  if (cached && cached.exp - 60 > now) return cached.token
  const head = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }))
  const claim = b64url(
    JSON.stringify({ iss: c.email, scope: SCOPE, aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600 }),
  )
  const sig = createSign('RSA-SHA256').update(`${head}.${claim}`).sign(c.key)
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${head}.${claim}.${b64url(sig)}` }),
    signal: AbortSignal.timeout(8000),
  })
  const j = (await res.json()) as { access_token?: string; expires_in?: number; error_description?: string }
  if (!res.ok || !j.access_token) throw new Error(j.error_description || `Google token request failed (${res.status})`)
  cached = { token: j.access_token, exp: now + (j.expires_in ?? 3600) }
  return j.access_token
}

const skip = (why: string): GscResult => ({ ok: true, status: 0, skipped: why })

/** Tell Google the sitemap changed. Only runs on the production deployment. */
export async function submitSitemap(): Promise<GscResult> {
  const c = config()
  if (!c) return skip('not configured')
  if (process.env.VERCEL_ENV !== 'production') return skip('not production')
  try {
    const token = await accessToken(c)
    const url = `https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(c.site)}/sitemaps/${encodeURIComponent(`${SITE}/sitemap.xml`)}`
    const res = await fetch(url, { method: 'PUT', headers: { authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(8000) })
    return res.ok ? { ok: true, status: res.status } : { ok: false, status: res.status, error: (await res.text()).slice(0, 300) }
  } catch (e) {
    console.error('Search Console sitemap submit failed', e)
    return { ok: false, status: 0, error: e instanceof Error ? e.message : 'failed' }
  }
}

/** Ask Google what it knows about one URL on this site. */
export async function inspectUrl(path: string): Promise<GscInspection> {
  const c = config()
  if (!c) return skip('not configured')
  try {
    const token = await accessToken(c)
    const res = await fetch('https://searchconsole.googleapis.com/v1/urlInspection/index:inspect', {
      method: 'POST',
      headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
      body: JSON.stringify({ inspectionUrl: path.startsWith('http') ? path : SITE + path, siteUrl: c.site, languageCode: 'en-CA' }),
      signal: AbortSignal.timeout(15000),
    })
    if (!res.ok) return { ok: false, status: res.status, error: (await res.text()).slice(0, 300) }
    const j = (await res.json()) as { inspectionResult?: { indexStatusResult?: Record<string, string> } }
    const s = j.inspectionResult?.indexStatusResult ?? {}
    return {
      ok: true,
      status: res.status,
      verdict: s.verdict,
      coverage: s.coverageState,
      indexing: s.indexingState,
      lastCrawl: s.lastCrawlTime,
      googleCanonical: s.googleCanonical,
      robots: s.robotsTxtState,
      fetch: s.pageFetchState,
    }
  } catch (e) {
    console.error('Search Console inspection failed', e)
    return { ok: false, status: 0, error: e instanceof Error ? e.message : 'failed' }
  }
}
