import { load, type CheerioAPI } from 'cheerio'
import templates from '@/content/templates.json'
import type { Post } from '@/lib/types'
import { SITE, bindImg, bindText, formatDate, setHead } from './util'
import { applyCarousels } from './carousel'

const LOGO =
  'https://cdn.prod.website-files.com/69ecc5fb6fc18880aa9fc6c6/69fe6c7428307ab091c9a49f_Coastline%20Films%20copy.png'

/**
 * Author for BlogPosting. A post bylined to Jacob points at the Person node every page
 * already declares (#jacob-degrace), so assistants tie the writing to a real person
 * (Nov 2026 AI visibility audit). Anything else stays the Organization.
 */
function authorJson(author: string | null): string {
  const name = (author ?? '').trim()
  if (/^jacob degrace$/i.test(name)) {
    return `{"@type": "Person", "@id": "${SITE}/#jacob-degrace", "name": "Jacob DeGrace", "url": "${SITE}/about"}`
  }
  if (name && !/^coastline films$/i.test(name)) {
    return `{"@type": "Person", "name": ${JSON.stringify(name).replace(/</g, '\\u003c')}}`
  }
  return `{"@type": "Organization", "@id": "${SITE}/#organization", "name": "Coastline Films", "url": "${SITE}"}`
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

const FIGURE_CSS = `
.post-rich-text figure{margin-left:auto !important;margin-right:auto !important}
.post-rich-text figure img{width:100% !important;height:auto !important;max-width:100% !important;margin:0 !important;display:block !important}
.post-rich-text figure figcaption{font-family:'Inter',sans-serif !important;font-size:12px !important;font-style:italic !important;color:rgba(228,221,203,.55) !important;text-align:left !important;margin:14px 0 0 !important;padding:0 !important;letter-spacing:.02em !important;line-height:1.5 !important}
`

/**
 * Photos placed in a post body as <figure><img width height><figcaption>.
 * Captions get the same small italic style as the template's section captions,
 * and portrait photos are capped to 82% of the screen height (width worked out
 * from the img's width/height attributes, so the box is sized before it loads).
 */
function styleFigures($: CheerioAPI) {
  const figs = $('.post-body-inner .post-rich-text figure')
  if (!figs.length) return
  figs.each((_, el) => {
    const fig = $(el)
    fig.removeAttr('style')
    const img = fig.find('img').first()
    const w = Number(img.attr('width')), h = Number(img.attr('height'))
    if (w > 0 && h > w) fig.attr('style', `max-width:min(100%, calc(82vh * ${(w / h).toFixed(4)})) !important`)
  })
  $('head').append(`<style id="cf-figure-css">${FIGURE_CSS}</style>`)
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
  const figs = $('.post-body-inner > .post-section-figure').toArray()
  const sections = [
    { img: p.section_image_1, caption: p.section_image_1_caption, alt: p.target_keyword },
    { img: p.section_image_2, caption: p.section_image_2_caption, alt: p.name },
  ]
  figs.forEach((fig, i) => {
    const s = sections[i]
    if (!s) return
    // No image: drop the whole figure instead of leaving an empty <img src="">
    if (!s.img?.url) {
      $(fig).remove()
      return
    }
    bindImg($(fig).find('img').first(), s.img, { alt: s.img?.alt || s.alt || '' })
    bindText($(fig).find('.post-section-caption').first(), s.caption)
  })

  applyCarousels($)
  styleFigures($)
  addFaqSchema($)

  return $.html()
}
