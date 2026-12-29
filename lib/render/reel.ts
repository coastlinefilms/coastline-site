import { isBrief, isCultureSeries, isForecast, type Post } from '@/lib/types'
import { formatDate } from './util'

/**
 * Field Notes index, "The Reel" layout (Nov 2026): a horizontal strip of story frames up top,
 * then every post in a filterable three-column grid. The page shell lives in content/pages.json
 * ('/blog'); these fill its <!--CMS:reel*--> markers.
 */

const esc = (s: string | null | undefined) =>
  (s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#x27;')

const slugify = (c: string | null | undefined) =>
  (c ?? '').toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

function img(p: Post, sizes: string, eager = false) {
  const url = p.hero_image?.url
  if (!url) return ''
  const srcset = p.hero_image?.srcset ? ` srcset="${esc(p.hero_image.srcset)}" sizes="${sizes}"` : ''
  return `<img src="${esc(url)}"${srcset} alt="${esc(p.hero_image?.alt || p.name)}" loading="${eager ? 'eager' : 'lazy'}" decoding="async">`
}

const minutes = (p: Post) => (p.reading_time_minutes ? `${p.reading_time_minutes} min` : '')

/**
 * Strip: the featured post first, then the crew's newest stories, six frames at most.
 * The Brief and The Forecast never take a frame. The Lineup and Field Study only fill frames the stories leave empty.
 */
export function reelStrip(sorted: Post[]) {
  const featured = sorted.find((p) => p.journal_featured && !isForecast(p) && !isCultureSeries(p))
  const rest = sorted.filter((p) => p !== featured && !isBrief(p) && !isForecast(p))
  const stories = rest.filter((p) => !isCultureSeries(p))
  const series = rest.filter((p) => isCultureSeries(p))
  const pick = [...(featured ? [featured] : []), ...stories, ...series].slice(0, 6)
  return pick
    .map(
      (p, i) =>
        `<a class="cfrl-frame" href="/blog/${esc(p.slug)}" data-post-slug="${esc(p.slug)}">${img(p, '(max-width: 900px) 78vw, 400px', i < 3)}<span class="cfrl-frame__shade" aria-hidden="true"></span><span class="cfrl-frame__txt"><span class="cfrl-mono">${esc(minutes(p))}</span><span class="cfrl-frame__t">${esc(p.name)}</span></span></a>`,
    )
    .join('')
}

/** Filter chips: All plus every category that has at least one post. */
export function reelFilters(sorted: Post[]) {
  const cats: { slug: string; label: string }[] = []
  for (const p of sorted) {
    const slug = slugify(p.category)
    if (slug && !cats.some((c) => c.slug === slug)) cats.push({ slug, label: p.category as string })
  }
  const order = ['the-brief', 'buyer-guide', 'project-breakdown', 'behind-the-scenes', 'the-lineup', 'field-study']
  cats.sort((a, b) => (order.indexOf(a.slug) + 1 || 99) - (order.indexOf(b.slug) + 1 || 99))
  const label = (c: { slug: string; label: string }) => (c.slug === 'buyer-guide' ? 'Buyer Guides' : c.label)
  return [
    `<button type="button" class="cfrl-chip" data-cat="all" aria-pressed="true">All</button>`,
    ...cats.map((c) => `<button type="button" class="cfrl-chip" data-cat="${c.slug}" aria-pressed="false">${esc(label(c))}</button>`),
  ].join('')
}

/** Grid: every post, newest first. */
export function reelGrid(sorted: Post[]) {
  return sorted
    .map((p) => {
      // The category gets its own span: post pages read it (and the <h3> title) when they build "You may also like" from /blog
      const cat = p.category ? `<span class="cfrl-cat">${esc(p.category)}</span>` : ''
      const meta = [cat, ...[minutes(p), formatDate(p.publish_date)].filter(Boolean).map(esc)].filter(Boolean).join('&nbsp; / &nbsp;')
      return `<a class="cfrl-card" href="/blog/${esc(p.slug)}" data-post-slug="${esc(p.slug)}" data-cat="${slugify(p.category)}"><span class="cfrl-card__ph">${img(p, '(max-width: 900px) 100vw, 33vw')}</span><span class="cfrl-card__body"><span class="cfrl-mono">${meta}</span><h3 class="cfrl-card__t">${esc(p.name)}</h3><span class="cfrl-card__ex">${esc(p.excerpt)}</span></span></a>`
    })
    .join('')
}

/** CollectionPage + ItemList structured data for /blog. */
export function reelSchema(sorted: Post[]) {
  const SITE = 'https://www.coastlinefilms.ca'
  const data = {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    '@id': `${SITE}/blog#collection`,
    name: 'Field Notes',
    url: `${SITE}/blog`,
    isPartOf: { '@id': `${SITE}/#website` },
    mainEntity: {
      '@type': 'ItemList',
      itemListElement: sorted.map((p, i) => ({ '@type': 'ListItem', position: i + 1, url: `${SITE}/blog/${p.slug}`, name: p.name })),
    },
  }
  return `<script type="application/ld+json">${JSON.stringify(data).replace(/</g, '\\u003c')}</script>`
}
