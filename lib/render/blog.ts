import { load, type CheerioAPI } from 'cheerio'
import templates from '@/content/templates.json'
import type { Post } from '@/lib/types'
import { SITE, bindImg, bindText, formatDate, setHead } from './util'
import { applyCarousels } from './carousel'
import { applyMarginPhotos } from './figures'
import { applyCalcCta } from './calc-cta'

const LOGO =
  'https://cdn.prod.website-files.com/69ecc5fb6fc18880aa9fc6c6/69fe6c7428307ab091c9a49f_Coastline%20Films%20copy.png'

/**
 * Author for BlogPosting. A post bylined to Jacob points at the Person node every page
 * already declares (#jacob-degrace), so assistants tie the writing to a real person
 * (Nov 2026 AI visibility audit). Anything else stays the Organization.
 */
function personJson(name: string): string {
  if (/^jacob degrace$/i.test(name)) {
    return `{"@type": "Person", "@id": "${SITE}/#jacob-degrace", "name": "Jacob DeGrace", "url": "${SITE}/about"}`
  }
  return `{"@type": "Person", "name": ${JSON.stringify(name).replace(/</g, '\\u003c')}}`
}

function authorJson(author: string | null): string {
  const name = (author ?? '').trim()
  if (!name || /^coastline films$/i.test(name)) {
    return `{"@type": "Organization", "@id": "${SITE}/#organization", "name": "Coastline Films", "url": "${SITE}"}`
  }
  // Co-written posts: "Brodie DeGrace + Jacob DeGrace" (also "&" or "and") become one Person each
  const names = name.split(/\s+(?:\+|&|and)\s+/i).map((n) => n.trim()).filter(Boolean)
  return names.length > 1 ? `[${names.map(personJson).join(', ')}]` : personJson(names[0])
}

function blogPostingJson(p: Post, canonical: string, image: string) {
  const j = (v: unknown) => JSON.stringify(v ?? '').replace(/</g, '\\u003c')
  return `
{
  "@context": "https://schema.org",
  "@type": "BlogPosting",
  "headline": ${j(p.name)},
  "description": ${j(p.excerpt)},
  "image": ${j(image)},
  "author": ${authorJson(p.author)},
  "publisher": {"@type": "Organization", "@id": "${SITE}/#organization", "name": "Coastline Films", "logo": {"@type": "ImageObject", "url": "${LOGO}"}},
  "datePublished": ${j(p.publish_date)},
  "dateModified": ${j(p.published_at ?? p.publish_date)},
  "mainEntityOfPage": {"@type": "WebPage", "@id": ${j(canonical)}},
  "articleSection": ${j(p.category)},
  "keywords": ${j(p.target_keyword)},
  "inLanguage": "en-CA",
  "isPartOf": {"@id": "${SITE}/#website"}
}
`
}

/**
 * FAQPage JSON-LD from a post's "Frequently asked questions" section
 * (an <h2> followed by <h3> questions, each answered by the paragraphs under it).
 * Helps search engines and AI assistants pick up the answers.
 */
function addFaqSchema($: CheerioAPI) {
  const h2 = $('.post-body-inner .post-rich-text h2')
    .filter((_, el) => /^(frequently asked questions|faqs?)\b/i.test($(el).text().trim()))
    .first()
  if (!h2.length) return
  const qa: { q: string; a: string }[] = []
  let node = h2.next()
  let cur: { q: string; a: string } | null = null
  while (node.length && !node.is('h2')) {
    if (node.is('h3')) {
      cur = { q: node.text().trim(), a: '' }
      qa.push(cur)
    } else if (cur && node.is('p, ul, ol')) {
      cur.a = (cur.a ? cur.a + ' ' : '') + node.text().replace(/\s+/g, ' ').trim()
    }
    node = node.next()
  }
  const items = qa.filter((x) => x.q && x.a)
  if (!items.length) return
  const json = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: items.map((x) => ({ '@type': 'Question', name: x.q, acceptedAnswer: { '@type': 'Answer', text: x.a } })),
  }
  $('head').append(`<script type="application/ld+json">${JSON.stringify(json).replace(/</g, '\\u003c')}</script>`)
}

/** Blog Posts Template (/blog/:slug). */
export function renderPost(p: Post): string {
  const $ = load((templates as { blog: string }).blog)
  const canonical = `${SITE}/blog/${p.slug}`
  // Webflow binds the share image to the Hero Image (OG Image is the fallback)
  const image = p.hero_image?.url || p.og_image?.url || ''

  setHead($, {
    title: p.seo_title || `${p.name} | Coastline Films`,
    description: p.meta_description ?? p.excerpt ?? '',
    ogTitle: `${p.name} | Coastline Films`,
    ogDescription: p.excerpt ?? '',
    ogImage: image,
    ogImageAlt: p.name,
    canonical,
  })
  $('html').attr('data-wf-item-slug', p.slug)
  $('head script[type="application/ld+json"]').each((_, el) => {
    if ($(el).text().includes('"BlogPosting"')) $(el).text(blogPostingJson(p, canonical, image))
  })

  // Hero
  const hero = $('.post-hero img.post-hero-img').first()
  bindImg(hero, p.hero_image, { alt: p.name })
  // The hero is the largest thing on screen: load it first, and only once (no background-image copy of the original)
  hero.removeAttr('style').attr('loading', 'eager').attr('fetchpriority', 'high')

  // Header
  bindText($('.post-eyebrow').first(), p.category)
  $('h1.post-title').first().text(p.name)
  bindText($('p.post-dek').first(), p.excerpt)
  bindText($('.post-byline-author').first(), p.author || 'Coastline Films')
  bindText($('.post-byline-meta').first(), formatDate(p.publish_date))

  // Body: part 1, image 1, part 2, image 2, part 3
  const parts = [p.body_part_1, p.body_part_2, p.body_part_3]
  $('.post-body-inner > .post-rich-text.w-richtext').each((i, el) => {
    $(el).html(parts[i] ?? '')
  })
  // Section images and every body photo use the margin-photo layout
  applyMarginPhotos($, [
    { img: p.section_image_1, caption: p.section_image_1_caption },
    { img: p.section_image_2, caption: p.section_image_2_caption },
  ])

  applyCarousels($)
  applyCalcCta($, p.slug)
  addFaqSchema($)

  return $.html()
}
