import type { CheerioAPI, Cheerio } from 'cheerio'
import type { Element } from 'domhandler'
import type { Img } from '@/lib/types'

/**
 * "Margin photos" layout for blog posts (Field Notes template, Nov 2026).
 *
 * Every photo in a post body, plus the two CMS section images, becomes
 *   <figure class="cf-mfig cf-mfig--portrait|landscape|auto cf-mfig--right|left">
 * Desktop/tablet: photos float beside the text, alternating right and left, so
 * no photo ever fills the screen. Each photo clears the one before it (clear:both),
 * so two photos never sit side by side with text squeezed into the gap between them.
 * Photos only float when the text column is at least 720px wide (a container
 * query), which always leaves 350px+ of text beside them; narrower columns use
 * the stacked layout. Lists and headings always start below a photo. Phone: portraits sit at ~56% width on
 * alternating sides with the caption beside them; landscapes run edge to edge.
 *
 * Orientation comes from the img's width/height attributes (or the section
 * image's width/height in the CMS). Unknown sizes start as landscape and a tiny
 * script switches them once the photo loads.
 *
 * Left alone: carousels, book covers, video posters, review cards, ads, playlists.
 */

const SKIP = '.cf-carousel, .cf-gallery, .cf-book, .cf-yt, .cf-rv, .tl-ad, .pl-card, .pl-shelf, picture'

const CSS = `
.post-body-inner .post-rich-text{display:flow-root;container-type:inline-size}
.post-rich-text .cf-mfig-clear{clear:both;height:0;margin:0;padding:0}
.post-rich-text figure.cf-mfig{float:none;clear:both;display:flex !important;align-items:flex-end;gap:14px;width:auto !important;max-width:none !important;margin:8px 0 28px !important;padding:0 !important}
.post-rich-text figure.cf-mfig img{display:block !important;width:100% !important;height:auto !important;max-width:100% !important;max-height:none !important;margin:0 !important;border-radius:3px;background:#0a0f0e}
.post-rich-text figure.cf-mfig figcaption{font-family:'Inter',sans-serif !important;font-size:12px !important;font-style:italic !important;line-height:1.5 !important;letter-spacing:.02em !important;color:rgba(228,221,203,.6) !important;text-align:left !important;margin:0 !important;padding:0 !important}
.post-rich-text figure.cf-mfig--portrait img{width:56% !important;flex:0 0 56%}
.post-rich-text figure.cf-mfig--portrait figcaption{flex:1}
.post-rich-text figure.cf-mfig--portrait.cf-mfig--right{flex-direction:row-reverse}
.post-rich-text figure.cf-mfig--portrait.cf-mfig--right figcaption{text-align:right !important}
.post-rich-text figure.cf-mfig--landscape,.post-rich-text figure.cf-mfig--auto{display:block !important}
.post-rich-text figure.cf-mfig--landscape figcaption,.post-rich-text figure.cf-mfig--auto figcaption{margin-top:12px !important}
.post-rich-text h2,.post-rich-text ul,.post-rich-text ol,.post-rich-text .cf-gallery,.post-rich-text .cf-book,.post-rich-text .cf-yt,.post-rich-text .cf-rv,.post-rich-text .tl-ad,.post-rich-text .pl-card,.post-rich-text .pl-shelf{clear:both}
@container (min-width:720px){
  .post-rich-text figure.cf-mfig{display:block !important;float:right;clear:both;width:38% !important;max-width:38% !important;margin:6px 0 22px 32px !important}
  .post-rich-text figure.cf-mfig--landscape,.post-rich-text figure.cf-mfig--auto{width:46% !important;max-width:46% !important}
  .post-rich-text figure.cf-mfig--left{float:left;margin:6px 32px 22px 0 !important}
  .post-rich-text figure.cf-mfig--portrait img{width:100% !important}
  .post-rich-text figure.cf-mfig figcaption,.post-rich-text figure.cf-mfig--portrait.cf-mfig--right figcaption{text-align:left !important;margin:12px 0 0 !important}
}
@media (max-width:767px){
  .post-rich-text figure.cf-mfig--landscape,.post-rich-text figure.cf-mfig--auto{width:calc(100% + 40px) !important;margin:8px -20px 28px !important}
  .post-rich-text figure.cf-mfig--landscape img,.post-rich-text figure.cf-mfig--auto img{border-radius:0}
  .post-rich-text figure.cf-mfig--landscape figcaption,.post-rich-text figure.cf-mfig--auto figcaption{padding:0 20px !important}
}
`

const JS = `(function(){[].forEach.call(document.querySelectorAll('figure.cf-mfig--auto'),function(f){var i=f.querySelector('img');if(!i)return;function s(){if(!i.naturalWidth)return;f.classList.remove('cf-mfig--auto');f.classList.add(i.naturalHeight>=i.naturalWidth*0.95?'cf-mfig--portrait':'cf-mfig--landscape')}if(i.complete)s();else i.addEventListener('load',s)})})();`

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

type Section = { img: Img; caption: string | null | undefined }
type Dims = { width?: number; height?: number }

function orientation(w: number, h: number) {
  if (!(w > 0 && h > 0)) return 'auto'
  return h >= w * 0.95 ? 'portrait' : 'landscape'
}

function figureHtml(src: string, alt: string, w: number, h: number, captionHtml: string) {
  const dims = w > 0 && h > 0 ? ` width="${w}" height="${h}"` : ''
  return (
    `<figure class="cf-mfig cf-mfig--${orientation(w, h)}"><img src="${esc(src)}" alt="${esc(alt)}"${dims} loading="lazy" decoding="async">` +
    (captionHtml ? `<figcaption>${captionHtml}</figcaption>` : '') +
    `</figure>`
  )
}

/** A photo that opens a section reads better under its heading: move it after the h2 it sits right above. */
function liftBelowHeading($: CheerioAPI, fig: Cheerio<Element>) {
  const next = fig.next()
  if (next.is('h2')) next.after(fig)
}

export function applyMarginPhotos($: CheerioAPI, sections: Section[]) {
  const blocks = $('.post-body-inner > .post-rich-text').toArray()
  if (!blocks.length) return

  // 1. Section images from the CMS move into the next body part, under its first heading
  $('.post-body-inner > .post-section-figure').remove()
  sections.forEach((s, i) => {
    if (!s.img?.url) return
    const d = s.img as unknown as Dims
    const html = figureHtml(s.img.url, s.img.alt || '', Number(d.width) || 0, Number(d.height) || 0, s.caption ? esc(s.caption) : '')
    const target = $(blocks[i + 1] ?? blocks[blocks.length - 1])
    const first = target.children().first()
    if (!first.length) target.append(html)
    else if (first.is('h2')) first.after(html)
    else target.prepend(html)
  })

  // 2. Bare photos (straight in the body, or alone in a paragraph) become figures
  $('.post-body-inner > .post-rich-text img').each((_, el) => {
    const img = $(el)
    if (img.closest(SKIP).length || img.closest('figure').length) return
    const parent = img.parent()
    const alone = parent.is('.post-rich-text') || (parent.is('p') && parent.children().length === 1 && parent.text().trim() === '')
    if (!alone) return
    const html = figureHtml(img.attr('src') || '', img.attr('alt') || '', Number(img.attr('width')) || 0, Number(img.attr('height')) || 0, '')
    if (parent.is('p')) parent.replaceWith(html)
    else img.replaceWith(html)
  })

  // 3. Every other figure (Webflow's, or written in the CMS) is rebuilt the same way
  $('.post-body-inner > .post-rich-text figure').each((_, el) => {
    const fig = $(el)
    if (fig.hasClass('cf-mfig') || fig.closest(SKIP).length) return
    const img = fig.find('img').first()
    if (!img.length || img.closest(SKIP).length) return
    let alt = img.attr('alt') || ''
    if (alt === '__wf_reserved_inherit') alt = ''
    const cap = fig.find('figcaption').first()
    const capHtml = cap.length && cap.text().trim() ? cap.html() || '' : ''
    fig.replaceWith(figureHtml(img.attr('src') || '', alt, Number(img.attr('width')) || 0, Number(img.attr('height')) || 0, capHtml))
  })

  // 4. Headings first, then alternate sides down the whole post
  const figs = $('.post-body-inner > .post-rich-text figure.cf-mfig')
  figs.each((_, el) => liftBelowHeading($, $(el as Element)))
  $('.post-body-inner > .post-rich-text figure.cf-mfig').each((i, el) => {
    $(el).addClass(i % 2 === 0 ? 'cf-mfig--right' : 'cf-mfig--left')
    // Hard stop before every photo. Text after a photo can otherwise flow up beside the
    // previous one, and a line that straddles the end of one photo and the start of the
    // next gets squeezed into the gap between them (a stranded word mid-screen).
    $(el).before('<div class="cf-mfig-clear" aria-hidden="true"></div>')
  })
  if (!figs.length) return

  $('head').append(`<style id="cf-mfig-css">${CSS}</style>`)
  if ($('figure.cf-mfig--auto').length) $('body').append(`<script id="cf-mfig-js">${JS}</script>`)
}
