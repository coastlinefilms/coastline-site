import { createHash, timingSafeEqual } from 'node:crypto'
import { put } from '@vercel/blob'
import { fetchRemoteImage, inspectImage, toWebJpeg } from '@/lib/forecast-image'
import { pingIndexNow } from '@/lib/indexnow'
import { purgeSite } from '@/lib/purge'
import { publicClient } from '@/lib/supabase/public'
import { submitSitemap, inspectUrl } from '@/lib/gsc'
import { isAgentSeries, isCultureSeries, isForecast } from '@/lib/types'

export const runtime = 'nodejs'
export const maxDuration = 60

/**
 * The Field Notes agent endpoint (Dec 2026). It began as The Forecast's endpoint and keeps that path.
 * The agent writes its post row straight to Supabase (site_blog_posts, in one of the agent series categories:
 * The Forecast, The Brief, The Lineup, Field Study), then calls this route for what only the site can do:
 *   - "preview" (JSON { source_url }): fetches an image it found and returns its size plus a small preview to look at
 *   - "image" (JSON { slug, kind, source_url }): fetches that image, re-encodes it and stores it in Vercel Blob
 *   - "image" (multipart: slug, kind, file): stores an image the agent made, such as a header graphic
 *   - "sync" (JSON { slug }): after a publish or unpublish, purges the CDN, pings IndexNow and resubmits the
 *     sitemap to Google Search Console, like a save in /admin
 *   - "inspect" (JSON { slug }): asks Search Console whether Google has crawled and indexed the post
 * Auth: "Authorization: Bearer <FORECAST_AGENT_TOKEN>". With no token set the route is switched off (503).
 * It never writes post rows. "sync" and "inspect" refuse a live post that is not in an agent series.
 */

const SLUG = /^[a-z0-9][a-z0-9-]{2,100}$/
const FORECAST_SLUG = /^the-forecast-/
const SLUG_HELP = 'slug must be a post slug: lowercase letters, numbers and hyphens.'
const KINDS = new Set(['hero', 'share', 'section-1', 'section-2'])
const MAX_UPLOAD_BYTES = 8 * 1024 * 1024
const UPLOAD_TYPES: Record<string, { ext: string; magic: (b: Uint8Array) => boolean }> = {
  'image/jpeg': { ext: 'jpg', magic: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  'image/png': { ext: 'png', magic: (b) => b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47 },
  'image/webp': {
    ext: 'webp',
    magic: (b) => String.fromCharCode(...b.slice(0, 4)) === 'RIFF' && String.fromCharCode(...b.slice(8, 12)) === 'WEBP',
  },
}

function auth(req: Request): 'ok' | 'off' | 'denied' {
  const want = process.env.FORECAST_AGENT_TOKEN
  if (!want) return 'off'
  const got = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '').trim()
  if (!got) return 'denied'
  const a = createHash('sha256').update(got).digest()
  const b = createHash('sha256').update(want).digest()
  return timingSafeEqual(a, b) ? 'ok' : 'denied'
}

const fail = (status: number, error: string) => Response.json({ ok: false, error }, { status })
const blobPath = (slug: string, kind: string, ext: string) =>
  `site/${FORECAST_SLUG.test(slug) ? 'forecast' : 'field-notes'}/${slug}-${kind}.${ext}`

export async function POST(req: Request) {
  const a = auth(req)
  if (a === 'off') return fail(503, 'The Forecast endpoint is not configured.')
  if (a === 'denied') return fail(401, 'Not authorized.')

  const type = req.headers.get('content-type') ?? ''
  if (type.startsWith('multipart/form-data')) return upload(req)
  if (!type.startsWith('application/json')) return fail(415, 'Send application/json, or multipart/form-data for an image file.')

  const text = await req.text()
  if (text.length > 4000) return fail(413, 'Body too large.')
  let b: Record<string, unknown>
  try {
    b = JSON.parse(text)
  } catch {
    return fail(400, 'Body is not JSON.')
  }
  if (b.action === 'sync') return sync(b)
  if (b.action === 'preview') return preview(b)
  if (b.action === 'image') return fromUrl(b)
  if (b.action === 'inspect') return inspect(b)
  return fail(400, 'action must be "sync", "preview", "image" or "inspect".')
}

/** Look at an image before choosing it. Body: { action: "preview", source_url }. */
async function preview(b: Record<string, unknown>) {
  const src = typeof b.source_url === 'string' ? b.source_url : ''
  if (!src) return fail(400, 'Add source_url.')
  try {
    const info = await inspectImage(await fetchRemoteImage(src))
    return Response.json({ ok: true, ...info })
  } catch (e) {
    return fail(422, e instanceof Error ? e.message : 'Could not read that image.')
  }
}

/** Host an image found on the web. Body: { action: "image", slug, kind, source_url }. */
async function fromUrl(b: Record<string, unknown>) {
  const slug = typeof b.slug === 'string' ? b.slug : ''
  const kind = typeof b.kind === 'string' ? b.kind : ''
  const src = typeof b.source_url === 'string' ? b.source_url : ''
  if (!SLUG.test(slug)) return fail(400, SLUG_HELP)
  if (!KINDS.has(kind)) return fail(400, 'kind must be hero, share, section-1 or section-2.')
  if (!src) return fail(400, 'Add source_url.')
  let web: Awaited<ReturnType<typeof toWebJpeg>>
  try {
    const buf = await fetchRemoteImage(src)
    await inspectImage(buf) // rejects anything that is not a real image
    web = await toWebJpeg(buf)
  } catch (e) {
    return fail(422, e instanceof Error ? e.message : 'Could not read that image.')
  }
  try {
    const blob = await put(blobPath(slug, kind, 'jpg'), web.data, { access: 'public', contentType: 'image/jpeg', addRandomSuffix: true })
    return Response.json({ ok: true, url: blob.url, width: web.width, height: web.height })
  } catch (e) {
    console.error('Forecast image upload failed', e)
    return fail(502, 'Image upload failed.')
  }
}

/** Store an image the agent made. Multipart fields: action=image, slug, kind, file. */
async function upload(req: Request) {
  let form: FormData
  try {
    form = await req.formData()
  } catch {
    return fail(400, 'Could not read the form.')
  }
  const slug = String(form.get('slug') ?? '')
  const kind = String(form.get('kind') ?? '')
  const file = form.get('file')
  if (form.get('action') !== 'image') return fail(400, 'action must be "image".')
  if (!SLUG.test(slug)) return fail(400, SLUG_HELP)
  if (!KINDS.has(kind)) return fail(400, 'kind must be hero, share, section-1 or section-2.')
  if (!(file instanceof File)) return fail(400, 'Attach the image as "file".')
  if (file.size > MAX_UPLOAD_BYTES) return fail(413, 'Images must be under 8 MB.')
  const spec = UPLOAD_TYPES[file.type]
  if (!spec) return fail(415, 'Images must be JPEG, PNG or WebP.')
  const bytes = new Uint8Array(await file.arrayBuffer())
  if (!spec.magic(bytes)) return fail(415, 'The file does not match its image type.')

  try {
    const blob = await put(blobPath(slug, kind, spec.ext), Buffer.from(bytes), {
      access: 'public',
      contentType: file.type,
      addRandomSuffix: true,
    })
    return Response.json({ ok: true, url: blob.url })
  } catch (e) {
    console.error('Forecast image upload failed', e)
    return fail(502, 'Image upload failed.')
  }
}

/** After a publish or unpublish: purge the CDN, and ping IndexNow if the post is live. Body: { action: "sync", slug, was_live? }. */
async function sync(b: Record<string, unknown>) {
  const slug = typeof b.slug === 'string' ? b.slug : ''
  if (!SLUG.test(slug)) return fail(400, SLUG_HELP)

  // The public view only returns published rows, so this also tells us whether the post is live
  const { data: post, error } = await publicClient()
    .from('site_blog_posts_public')
    .select('slug, category, journal_featured')
    .eq('slug', slug)
    .maybeSingle()
  if (error) return fail(502, `Could not read the post: ${error.message}`)
  if (post && !isAgentSeries(post)) return fail(409, 'That post is not in an agent series category.')

  await purgeSite()

  if (!post) {
    // Draft, or just unpublished: the CDN purge drops any old cached copy.
    // IndexNow only needs a ping when a live URL changes, so send was_live: true after an unpublish.
    const indexnow = b.was_live === true ? await pingIndexNow([`/blog/${slug}`, '/blog']) : null
    return Response.json({ ok: true, live: false, purged: true, indexnow })
  }

  const [indexnow, google] = await Promise.all([pingIndexNow([`/blog/${slug}`, '/blog']), submitSitemap()])
  const warnings: string[] = []
  if (post.journal_featured && (isForecast(post) || isCultureSeries(post)))
    warnings.push('journal_featured is true on this post. Posts in this series are never featured; set it to false.')
  if (!google.ok) warnings.push(`Google Search Console did not take the sitemap: ${google.error ?? google.status}`)
  return Response.json({ ok: true, live: true, purged: true, indexnow, google, warnings })
}

/** Has Google crawled and indexed this post? Body: { action: "inspect", slug }. */
async function inspect(b: Record<string, unknown>) {
  const slug = typeof b.slug === 'string' ? b.slug : ''
  if (!SLUG.test(slug)) return fail(400, SLUG_HELP)
  const { data: post, error } = await publicClient().from('site_blog_posts_public').select('slug, category').eq('slug', slug).maybeSingle()
  if (error) return fail(502, `Could not read the post: ${error.message}`)
  if (!post) return fail(404, 'That post is not published.')
  if (!isAgentSeries(post)) return fail(409, 'That post is not in an agent series category.')
  const google = await inspectUrl(`/blog/${slug}`)
  return Response.json({ ok: google.ok, slug, google })
}
