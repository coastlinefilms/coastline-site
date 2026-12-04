import { createHash, timingSafeEqual } from 'node:crypto'
import { put } from '@vercel/blob'
import { pingIndexNow } from '@/lib/indexnow'
import { purgeSite } from '@/lib/purge'
import { publicClient } from '@/lib/supabase/public'
import { isForecast } from '@/lib/types'

export const runtime = 'nodejs'

/**
 * The Forecast agent endpoint (Dec 2026).
 * The monthly Forecast agent writes its post row straight to Supabase (site_blog_posts, category "The Forecast"),
 * then calls this route for the two things only the site can do:
 *   - action "image" (multipart): stores a Forecast image in Vercel Blob and returns its public URL
 *   - action "sync" (JSON): after a publish or unpublish, purges the CDN and pings IndexNow, like a save in /admin
 * Auth: "Authorization: Bearer <FORECAST_AGENT_TOKEN>". With no token set the route is switched off (503).
 * It only accepts Forecast slugs, never writes post rows, and never touches any other post.
 */

const SLUG = /^the-forecast-[a-z0-9-]{3,80}$/
const KINDS = new Set(['hero', 'share', 'section-1', 'section-2'])
const MAX_IMAGE_BYTES = 8 * 1024 * 1024
const IMAGE_TYPES: Record<string, { ext: string; magic: (b: Uint8Array) => boolean }> = {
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

export async function POST(req: Request) {
  const a = auth(req)
  if (a === 'off') return fail(503, 'The Forecast endpoint is not configured.')
  if (a === 'denied') return fail(401, 'Not authorized.')

  const type = req.headers.get('content-type') ?? ''
  if (type.startsWith('multipart/form-data')) return image(req)
  if (type.startsWith('application/json')) return sync(req)
  return fail(415, 'Send multipart/form-data for an image or application/json for a sync.')
}

/** Store one Forecast image in Vercel Blob. Fields: action=image, slug, kind (hero | share | section-1 | section-2), file. */
async function image(req: Request) {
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
  if (!SLUG.test(slug)) return fail(400, 'slug must look like the-forecast-<month>-<year>.')
  if (!KINDS.has(kind)) return fail(400, 'kind must be hero, share, section-1 or section-2.')
  if (!(file instanceof File)) return fail(400, 'Attach the image as "file".')
  if (file.size > MAX_IMAGE_BYTES) return fail(413, 'Images must be under 8 MB.')
  const spec = IMAGE_TYPES[file.type]
  if (!spec) return fail(415, 'Images must be JPEG, PNG or WebP.')
  const bytes = new Uint8Array(await file.arrayBuffer())
  if (!spec.magic(bytes)) return fail(415, 'The file does not match its image type.')

  try {
    const blob = await put(`forecast/${slug}-${kind}.${spec.ext}`, Buffer.from(bytes), {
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

/** After the agent publishes or unpublishes a Forecast post: purge the CDN, and ping IndexNow if the post is live. Body: { action: "sync", slug }. */
async function sync(req: Request) {
  const text = await req.text()
  if (text.length > 2000) return fail(413, 'Body too large.')
  let b: Record<string, unknown>
  try {
    b = JSON.parse(text)
  } catch {
    return fail(400, 'Body is not JSON.')
  }
  const slug = typeof b.slug === 'string' ? b.slug : ''
  if (b.action !== 'sync') return fail(400, 'action must be "sync".')
  if (!SLUG.test(slug)) return fail(400, 'slug must look like the-forecast-<month>-<year>.')

  // The public view only returns published rows, so this also tells us whether the post is live
  const { data: post, error } = await publicClient()
    .from('site_blog_posts_public')
    .select('slug, category, journal_featured')
    .eq('slug', slug)
    .maybeSingle()
  if (error) return fail(502, `Could not read the post: ${error.message}`)
  if (post && !isForecast(post)) return fail(409, 'That post is not in The Forecast category.')

  await purgeSite()

  if (!post) {
    // Draft, or just unpublished: the CDN purge drops any old cached copy.
    // IndexNow only needs a ping when a live URL changes, so send was_live: true after an unpublish.
    const indexnow = b.was_live === true ? await pingIndexNow([`/blog/${slug}`, '/blog']) : null
    return Response.json({ ok: true, live: false, purged: true, indexnow })
  }

  const indexnow = await pingIndexNow([`/blog/${slug}`, '/blog'])
  const warnings = post.journal_featured ? ['journal_featured is true on this post. Forecast posts are never featured; set it to false.'] : []
  return Response.json({ ok: true, live: true, purged: true, indexnow, warnings })
}
