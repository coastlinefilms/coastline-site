import type { CheerioAPI } from 'cheerio'

/**
 * The cost calculator card inside every Field Notes post. It replaces Webflow's .post-calc-cta box.
 *
 * Built from the conversion rules in Jacob's brain (Hormozi lead magnets and CTAs, brand voice §8):
 *   - Sell the result, not the tool: the headline is about knowing the number before a sales call.
 *   - Give the answer on the page: pick a project and a region, and the real range shows right here.
 *   - One exact next step (a pre-filled full estimate), proof beside the ask, a softer second ask.
 *   - Site rules: no eyebrow, no teal panel, light-then-bold headline, buttons sized to their text,
 *     links open in a new tab.
 *
 * The ranges mirror the calculator page script in content/pages.json (B, NOTE and the 15% BC
 * uplift). Change both together.
 */

type Kind = 'social' | 'film' | 'campaign' | 'retainer'
type Region = 'bc' | 'on'

const B: Record<Kind, [number, number]> = {
  social: [1500, 5000],
  film: [8000, 20000],
  campaign: [20000, 45000],
  retainer: [1800, 3500],
}
const NOTE: Record<Kind, string> = {
  social: 'Lean crew, cut into short edits for Instagram, TikTok and ads.',
  film: 'A 60 to 120 second hero film with full colour grade, sound mix and social cutdowns.',
  campaign: 'Multiple assets across locations: hero film, cutdowns, photography and an ad rollout.',
  retainer: 'Same team every month, shooting and delivering fresh edits and photos on a set schedule.',
}
const TYPES: [Kind, string][] = [
  ['social', 'Social content'],
  ['film', 'Brand film'],
  ['campaign', 'Full campaign'],
  ['retainer', 'Monthly retainer'],
]
const REGIONS: [Region, string][] = [
  ['bc', 'BC'],
  ['on', 'Ontario'],
]

const round250 = (n: number) => Math.round(n / 250) * 250
const money = (n: number) => '$' + n.toLocaleString('en-CA')

/** Same maths as the calculator page for one shoot day and no extras. */
export function estimate(kind: Kind, region: Region): [number, number] {
  let [lo, hi] = B[kind]
  if (region !== 'on') {
    lo *= 1.15
    hi *= 1.15
  }
  lo = round250(lo)
  hi = round250(hi)
  if (kind === 'retainer' && lo < 1800) lo = 1800
  return [lo, hi]
}

function priceHtml(kind: Kind, region: Region) {
  const [lo, hi] = estimate(kind, region)
  const plus = kind === 'campaign' ? '+' : ''
  return `${money(lo)} to ${money(hi)}${plus}${kind === 'retainer' ? '<small>&nbsp;/&nbsp;month</small>' : ''}`
}

function noteText(kind: Kind, region: Region) {
  const where = region === 'bc' ? 'in BC' : 'in Ontario'
  return kind === 'retainer' ? `1 shoot day a month ${where}. ${NOTE[kind]}` : `1 shoot day ${where}. ${NOTE[kind]}`
}

const href = (kind: Kind, region: Region) => `/video-production-cost-calculator?type=${kind}&region=${region}`

/** Starting point for a post: retainer for builder and retainer posts, Ontario for Ontario posts, else a BC brand film. */
function defaults(slug: string): { kind: Kind; region: Region } {
  const s = slug.toLowerCase()
  const kind: Kind = /retainer|builder/.test(s) ? 'retainer' : 'film'
  const region: Region = /ontario|muskoka|toronto/.test(s) ? 'on' : 'bc'
  return { kind, region }
}

const ARROW =
  '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>'

export function calcCtaHtml(slug: string): string {
  const { kind, region } = defaults(slug)
  const opt = (k: string, label: string, on: boolean, attr: string) =>
    `<button type="button" class="cfq__opt" ${attr}="${k}" aria-pressed="${on}">${label}</button>`
  return (
    `<aside class="cfq" aria-label="Video cost estimate">` +
    `<div class="cfq__copy">` +
    `<p class="cfq__h"><span>Know what your video costs</span> <b>before you call anyone.</b></p>` +
    `<p class="cfq__p">Pick what you're making. You get the range we see on real 2026 quotes across BC and Ontario, in CAD. No email, no sales call.</p>` +
    `</div>` +
    `<p class="cfq__proof">140+ clients since 2020, including <b>National Geographic</b>, <b>Toyota Canada</b> and <b>White Claw</b>.</p>` +
    `<div class="cfq__tool" data-kind="${kind}" data-region="${region}">` +
    `<div class="cfq__opts" role="group" aria-label="What are you making?">${TYPES.map(([k, l]) => opt(k, l, k === kind, 'data-kind')).join('')}</div>` +
    `<div class="cfq__seg" role="group" aria-label="Where are you shooting?">${REGIONS.map(([k, l]) => opt(k, l, k === region, 'data-region')).join('')}</div>` +
    `<div class="cfq__out" aria-live="polite"><p class="cfq__price">${priceHtml(kind, region)}</p><p class="cfq__note">${noteText(kind, region)}</p></div>` +
    `<a class="cfq__btn" href="${href(kind, region)}" target="_blank" rel="noopener">Build my full estimate ${ARROW}</a>` +
    `<p class="cfq__alt">Rather talk it through? <a href="/contact" target="_blank" rel="noopener">Book a free 15-minute call</a>. No deck, no pitch.</p>` +
    `</div>` +
    `</aside>`
  )
}

const FONT = `"Neue Montreal","neue-montreal",-apple-system,BlinkMacSystemFont,"Helvetica Neue",sans-serif`

const CSS = `
.cfq{position:relative;clear:both;isolation:isolate;overflow:hidden;display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.05fr);grid-template-areas:"copy tool" "proof tool";column-gap:48px;row-gap:28px;align-items:center;margin:64px 0;padding:44px;border-radius:22px;background:linear-gradient(160deg,#1d2220 0%,#161917 55%,#131514 100%);border:1px solid rgba(228,221,203,.1);font-family:${FONT};color:#E4DDCB;text-align:left}
.cfq::before{content:"";position:absolute;width:640px;height:640px;right:-260px;top:-320px;border-radius:50%;background:radial-gradient(circle,rgba(90,107,71,.24) 0%,rgba(90,107,71,0) 65%);z-index:-1;pointer-events:none}
.cfq p{margin:0}
.cfq__copy{grid-area:copy;align-self:end}
.cfq__proof{grid-area:proof;align-self:start;font-size:13px;line-height:1.5;color:rgba(228,221,203,.5);max-width:36ch}
.cfq__proof b{font-weight:600;color:rgba(228,221,203,.85)}
.cfq__h{font-size:clamp(28px,3vw,38px) !important;line-height:1.08 !important;letter-spacing:-.015em;color:#E4DDCB;font-family:${FONT} !important;text-wrap:balance}
.cfq__h span{font-weight:300}
.cfq__h b{font-weight:800;color:#FFFFFF;letter-spacing:0}
.cfq__p{margin-top:16px !important;font-size:16px;line-height:1.55;color:rgba(228,221,203,.72);max-width:34ch}
.cfq__tool{grid-area:tool;container-type:inline-size;background:rgba(12,14,13,.55);border-radius:18px;padding:22px;display:flex;flex-direction:column;gap:12px}
.cfq__opts,.cfq__seg{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px}
.cfq__opt{font:inherit;font-size:14.5px;line-height:1.2;cursor:pointer;text-align:left;padding:11px 14px;min-height:44px;border-radius:10px;border:1px solid rgba(228,221,203,.14);background:transparent;color:#AEB3AC;transition:background-color .2s ease,color .2s ease,border-color .2s ease}
.cfq__seg .cfq__opt{text-align:center;min-height:40px;padding:9px 12px}
.cfq__opt:hover{border-color:rgba(228,221,203,.4);color:#E4DDCB}
.cfq__opt[aria-pressed="true"]{background:rgba(228,221,203,.12);border-color:rgba(228,221,203,.7);color:#FFFFFF;font-weight:600}
.cfq__opt:focus-visible,.cfq__btn:focus-visible,.cfq__alt a:focus-visible{outline:2px solid #E4DDCB;outline-offset:2px}
.cfq__out{padding:10px 2px 2px}
.cfq__price{white-space:nowrap;font-size:28px;font-size:clamp(22px,8.6cqi,36px);font-weight:800;line-height:1.1;color:#FFFFFF;font-variant-numeric:tabular-nums;letter-spacing:0}
.cfq__price small{display:inline-block;white-space:nowrap;font-size:.45em;font-weight:500;color:rgba(228,221,203,.6)}
.cfq__note{margin-top:6px !important;font-size:13.5px;line-height:1.45;color:rgba(228,221,203,.6)}
.cfq__btn{align-self:flex-start;display:inline-flex;align-items:center;gap:10px;margin-top:6px;padding:14px 22px;border-radius:999px;background:#E4DDCB;border:1.5px solid #E4DDCB;color:#121413 !important;font-size:15px;font-weight:700;text-decoration:none !important;line-height:1;transition:background-color .25s ease,color .25s ease}
.cfq__btn:hover{background:transparent;color:#E4DDCB !important}
.cfq__btn svg{transition:transform .25s ease}
.cfq__btn:hover svg{transform:translateX(3px)}
.cfq__alt{font-size:13.5px;line-height:1.5;color:rgba(228,221,203,.6)}
.cfq__alt a{white-space:nowrap;color:#E4DDCB !important;text-decoration:underline;text-underline-offset:3px;text-decoration-color:rgba(228,221,203,.4)}
.cfq__alt a:hover{text-decoration-color:#E4DDCB}
@media (max-width:860px){
  .cfq{grid-template-columns:1fr;grid-template-areas:"copy" "tool" "proof";row-gap:22px;padding:28px 22px;margin:48px 0;border-radius:18px}
  .cfq__p,.cfq__proof{max-width:none}
  .cfq__tool{padding:16px}
}
@media (prefers-reduced-motion:reduce){.cfq__opt,.cfq__btn,.cfq__btn svg{transition:none}}
`

/** Updates the range in place. Mirrors estimate() above. */
const JS = `(function(){
var B=${JSON.stringify(B)},N=${JSON.stringify(NOTE)};
function r(n){return Math.round(n/250)*250}function f(n){return '$'+n.toLocaleString('en-CA')}
document.querySelectorAll('.cfq__tool').forEach(function(t){
  function draw(){var k=t.getAttribute('data-kind'),g=t.getAttribute('data-region'),b=B[k],lo=b[0],hi=b[1];
    if(g!=='on'){lo*=1.15;hi*=1.15}lo=r(lo);hi=r(hi);if(k==='retainer'&&lo<1800)lo=1800;
    t.querySelector('.cfq__price').innerHTML=f(lo)+' to '+f(hi)+(k==='campaign'?'+':'')+(k==='retainer'?'<small>&nbsp;/&nbsp;month</small>':'');
    t.querySelector('.cfq__note').textContent=(k==='retainer'?'1 shoot day a month ':'1 shoot day ')+(g==='bc'?'in BC. ':'in Ontario. ')+N[k];
    t.querySelector('.cfq__btn').setAttribute('href','/video-production-cost-calculator?type='+k+'&region='+g)}
  t.addEventListener('click',function(e){var o=e.target.closest('.cfq__opt');if(!o)return;
    var a=o.hasAttribute('data-kind')?'data-kind':'data-region';
    o.parentNode.querySelectorAll('.cfq__opt').forEach(function(x){x.setAttribute('aria-pressed',x===o?'true':'false')});
    t.setAttribute(a,o.getAttribute(a));draw()})
})})();`

/** Swap the Webflow calculator box for the new card, once per post. */
export function applyCalcCta($: CheerioAPI, slug: string) {
  const old = $('.post-calc-cta')
  if (!old.length) return
  old.first().replaceWith(calcCtaHtml(slug))
  old.slice(1).remove()
  $('head').append(`<style id="cf-calc-cta-css">${CSS}</style>`)
  $('body').append(`<script id="cf-calc-cta-js">${JS}</script>`)
}
