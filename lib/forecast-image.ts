import { lookup } from 'node:dns/promises'
import { isIPv4 } from 'node:net'
import sharp from 'sharp'

/**
 * Remote image handling for /api/forecast (Dec 2026).
 * Claude's workspace cannot download images from most hosts, so the Forecast agent hands the site a URL
 * it found (Wikimedia Commons, Unsplash, an organizer's press page, Coastline's own Blob images) and the
 * site fetches it, checks it, re-encodes it and returns a small preview the agent can look at.
 */

export const MAX_REMOTE_BYTES = 25 * 1024 * 1024
const UA = 'CoastlineFilms-Forecast/1.0 (+https://www.coastlinefilms.ca; jacob@coastlinefilms.ca)'

/** Private, loopback, link-local, carrier-grade NAT and multicast ranges: never fetched (SSRF guard). */
export function isPrivateIp(ip: string): boolean {
  const v = ip.toLowerCase()
  if (v.startsWith('::ffff:')) return isPrivateIp(v.slice(7))
  if (isIPv4(v)) {
    const [a, b] = v.split('.').map(Number)
    return (
      a === 0 || a === 10 || a === 127 || a >= 224 ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168)
    )
  }
  return v === '::' || v === '::1' || /^f[cd]/.test(v) || /^fe[89ab]/.test(v) || v.startsWith('ff')
}

async function checkUrl(raw: string): Promise<URL> {
  let u: URL
  try {
    u = new URL(raw)
  } catch {
    throw new Error('That is not a valid URL.')
  }
  if (u.protocol !== 'https:') throw new Error('Only https image URLs are accepted.')
  if (u.username || u.password || (u.port && u.port !== '443')) throw new Error('That URL is not allowed.')
  const addrs = await lookup(u.hostname, { all: true }).catch(() => [])
  if (!addrs.length) throw new Error('That host could not be found.')
  if (addrs.some((a) => isPrivateIp(a.address))) throw new Error('That host is not allowed.')
  return u
}

/** Download an image over https, following up to 3 redirects (each re-checked), capped at 25 MB. */
export async function fetchRemoteImage(raw: string): Promise<Buffer> {
  let url = await checkUrl(raw)
  for (let hop = 0; hop < 4; hop++) {
    const res = await fetch(url, {
      redirect: 'manual',
      headers: { 'user-agent': UA, accept: 'image/avif,image/webp,image/png,image/jpeg,image/*;q=0.8' },
      signal: AbortSignal.timeout(20000),
    })
    if (res.status >= 300 && res.status < 400) {
      const loc = res.headers.get('location')
      if (!loc) throw new Error('The image URL redirected without a location.')
      url = await checkUrl(new URL(loc, url).toString())
      continue
    }
    if (!res.ok || !res.body) throw new Error(`The image URL answered ${res.status}.`)
    if (Number(res.headers.get('content-length') ?? 0) > MAX_REMOTE_BYTES) throw new Error('The image is over 25 MB.')
    const reader = res.body.getReader()
    const chunks: Uint8Array[] = []
    let total = 0
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      total += value.byteLength
      if (total > MAX_REMOTE_BYTES) {
        await reader.cancel()
        throw new Error('The image is over 25 MB.')
      }
      chunks.push(value)
    }
    return Buffer.concat(chunks)
  }
  throw new Error('The image URL redirected too many times.')
}

export type Inspected = { format: string; width: number; height: number; bytes: number; preview: string }

/** Decode with sharp (rejects anything that is not a real raster image) and make a 640px JPEG preview. */
export async function inspectImage(buf: Buffer): Promise<Inspected> {
  const meta = await sharp(buf, { failOn: 'error', limitInputPixels: 120_000_000 }).metadata().catch(() => null)
  if (!meta?.format || !['jpeg', 'png', 'webp', 'avif', 'heif', 'tiff'].includes(meta.format)) {
    throw new Error('That URL is not a JPEG, PNG, WebP, AVIF, HEIF or TIFF image.')
  }
  const rotated = (meta.orientation ?? 1) >= 5
  const width = (rotated ? meta.height : meta.width) ?? 0
  const height = (rotated ? meta.width : meta.height) ?? 0
  const preview = await sharp(buf, { limitInputPixels: 120_000_000 })
    .rotate()
    .resize({ width: 640, height: 640, fit: 'inside', withoutEnlargement: true })
    .jpeg({ quality: 72 })
    .toBuffer()
  return { format: meta.format, width, height, bytes: buf.byteLength, preview: preview.toString('base64') }
}

/** The copy the site serves: upright, at most 2400px on the long side, JPEG, metadata stripped. */
export async function toWebJpeg(buf: Buffer): Promise<{ data: Buffer; width: number; height: number }> {
  const { data, info } = await sharp(buf, { limitInputPixels: 120_000_000 })
    .rotate()
    .resize({ width: 2400, height: 2400, fit: 'inside', withoutEnlargement: true })
    .jpeg({ quality: 85, mozjpeg: true })
    .toBuffer({ resolveWithObject: true })
  return { data, width: info.width, height: info.height }
}
