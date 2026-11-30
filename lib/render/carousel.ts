import type { CheerioAPI } from 'cheerio'

/**
 * Photo carousels inside blog post bodies.
 *
 * In the CMS, a carousel is written as a plain list of images:
 *   <div class="cf-carousel" data-caption="Optional caption"><img ...><img ...></div>
 * The renderer wraps it with arrow buttons and a counter, and adds the CSS and
 * a small script once per page. Phones swipe; desktops get arrows, arrow keys
 * and click-and-drag. The CSS beats the rich-text rule that forces every
 * .post-rich-text img to full width.
 */

const CSS = `
.post-rich-text .cf-gallery{position:relative;clear:both;margin:2.6em 0 !important}
.post-rich-text .cf-gallery__viewport{position:relative;container-type:inline-size}
.post-rich-text .cf-carousel{display:flex !important;align-items:center;gap:12px;overflow-x:auto;overflow-y:hidden;scroll-snap-type:x mandatory;scroll-behavior:smooth;scrollbar-width:none;-webkit-overflow-scrolling:touch;overscroll-behavior-x:contain;outline:none;cursor:grab;margin:0 !important;padding:0 !important}
.post-rich-text .cf-carousel::-webkit-scrollbar{display:none}
.post-rich-text .cf-carousel.is-dragging{cursor:grabbing;scroll-snap-type:none;scroll-behavior:auto}
.post-rich-text .cf-carousel img{height:438px !important;height:min(62vh,56.25cqw) !important;width:auto !important;max-width:none !important;margin:0 !important;display:block !important;flex:0 0 auto;scroll-snap-align:start;border-radius:4px;object-fit:cover;background:#0a0f0e;user-select:none;-webkit-user-drag:none}
.post-rich-text .cf-gallery__btn{position:absolute;top:50%;transform:translateY(-50%);z-index:2;width:44px;height:44px;border-radius:999px;border:0;padding:0;display:flex;align-items:center;justify-content:center;background:rgba(18,20,19,.72);color:#E4DDCB;cursor:pointer;transition:opacity .2s ease,background .2s ease;-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px)}
.post-rich-text .cf-gallery__btn:hover{background:rgba(18,20,19,.92)}
.post-rich-text .cf-gallery__btn:focus-visible{outline:2px solid #E4DDCB;outline-offset:2px}
.post-rich-text .cf-gallery__btn[disabled]{opacity:0;pointer-events:none}
.post-rich-text .cf-gallery__btn--prev{left:12px}
.post-rich-text .cf-gallery__btn--next{right:12px}
.post-rich-text .cf-gallery__btn svg{width:18px;height:18px;display:block}
.post-rich-text .cf-gallery__foot{display:flex;flex-direction:row-reverse;align-items:center;justify-content:space-between;gap:16px;margin-top:16px;font-family:'Inter',sans-serif;font-size:12px;line-height:1.5;letter-spacing:.02em;color:rgba(228,221,203,.6)}
.post-rich-text .cf-gallery__cap{font-style:italic}
.post-rich-text .cf-gallery__dots{display:flex;gap:8px;align-items:center;flex:0 0 auto}
.post-rich-text .cf-gallery__dot{position:relative;width:8px;height:8px;padding:0;border:0;border-radius:999px;background:rgba(228,221,203,.3);cursor:pointer;transition:width .4s cubic-bezier(.22,.61,.36,1),background-color .4s ease}
.post-rich-text .cf-gallery__dot::after{content:"";position:absolute;left:-6px;right:-6px;top:-18px;bottom:-18px}
.post-rich-text .cf-gallery__dot.is-on{width:28px;background:#E4DDCB}
.post-rich-text .cf-gallery__dot:focus-visible{outline:2px solid #E4DDCB;outline-offset:3px}
.post-rich-text .cf-gallery__live{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
@media (hover:none){.post-rich-text .cf-gallery__btn{display:none}}
@media (max-width:767px){
  .post-rich-text .cf-gallery__foot{flex-direction:column;align-items:center;gap:12px}
  .post-rich-text .cf-gallery__cap{align-self:flex-start}
  .post-rich-text .cf-carousel{align-items:flex-start;transition:height .35s cubic-bezier(.22,.61,.36,1)}
  .post-rich-text .cf-carousel img{width:84vw !important;height:auto !important;max-width:none !important;max-height:62vh;object-fit:cover;scroll-snap-align:center}
}
@media (prefers-reduced-motion:reduce){.post-rich-text .cf-carousel{scroll-behavior:auto}.post-rich-text .cf-gallery__dot{transition:none}}
`

const JS = `(function(){
function init(g){
  var t=g.querySelector('.cf-carousel');if(!t)return;
  var s=[].slice.call(t.querySelectorAll('img'));if(!s.length)return;
  var prev=g.querySelector('.cf-gallery__btn--prev'),next=g.querySelector('.cf-gallery__btn--next'),count=g.querySelector('.cf-gallery__live'),dots=[].slice.call(g.querySelectorAll('.cf-gallery__dot'));
  var cur=0,lock=0,tm=0,target=null;
  function max(){return t.scrollWidth-t.clientWidth}
  function pos(i){return Math.min(max(),s[i].offsetLeft-s[0].offsetLeft)}
  function near(){var x=t.scrollLeft;if(x>=max()-4)return s.length-1;var b=0,d=1e9;s.forEach(function(el,i){var o=Math.abs(pos(i)-x);if(o<d){d=o;b=i}});return b}
  var mq=window.matchMedia('(max-width:767px)');
  function fit(){if(!mq.matches){t.style.height='';return}var h=s[cur].getBoundingClientRect().height;if(h>40)t.style.height=Math.round(h)+'px'}
  function paint(){fit();if(count)count.textContent='Photo '+(cur+1)+' of '+s.length;dots.forEach(function(d,k){var on=k===cur;d.classList.toggle('is-on',on);if(on)d.setAttribute('aria-current','true');else d.removeAttribute('aria-current')});if(prev)prev.disabled=cur<=0;if(next)next.disabled=cur>=s.length-1||t.scrollLeft>=max()-4&&cur>=near()}
  function go(i){cur=Math.max(0,Math.min(s.length-1,i));target=pos(cur);lock=Date.now()+2500;paint();t.scrollTo({left:target,behavior:'smooth'})}
  if(prev)prev.addEventListener('click',function(){go(cur-1)});
  if(next)next.addEventListener('click',function(){go(cur+1)});
  dots.forEach(function(d,k){d.addEventListener('click',function(){go(k)})});
  t.addEventListener('keydown',function(e){if(e.key==='ArrowRight'){e.preventDefault();go(cur+1)}else if(e.key==='ArrowLeft'){e.preventDefault();go(cur-1)}});
  function settle(){if(target!==null){if(Math.abs(t.scrollLeft-target)>4&&Date.now()<lock)return;target=null}cur=near();paint()}
  t.addEventListener('scroll',function(){clearTimeout(tm);tm=setTimeout(settle,120)},{passive:true});
  window.addEventListener('resize',function(){t.scrollLeft=pos(cur);paint()});
  s.forEach(function(el){if(!el.complete)el.addEventListener('load',fit)});
  var down=false,sx=0,sl=0,moved=false;
  t.addEventListener('pointerdown',function(e){if(e.pointerType!=='mouse'||e.button!==0)return;down=true;moved=false;sx=e.clientX;sl=t.scrollLeft;t.classList.add('is-dragging');t.setPointerCapture(e.pointerId)});
  t.addEventListener('pointermove',function(e){if(!down)return;var dx=e.clientX-sx;if(Math.abs(dx)>3)moved=true;t.scrollLeft=sl-dx});
  function end(){if(!down)return;down=false;t.classList.remove('is-dragging');if(moved){target=null;go(near())}}
  t.addEventListener('pointerup',end);t.addEventListener('pointercancel',end);
  t.addEventListener('click',function(e){if(moved){e.preventDefault();e.stopPropagation()}},true);
  paint();
}
function run(){[].forEach.call(document.querySelectorAll('.cf-gallery'),init)}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',run);else run();
})();`

const CHEVRON = (d: string) =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

/** Wrap every .cf-carousel in the post body and add the carousel CSS + script once. */
export function applyCarousels($: CheerioAPI) {
  const tracks = $('.post-body-inner .cf-carousel')
  if (!tracks.length) return

  tracks.each((_, el) => {
    const track = $(el)
    const imgs = track.find('img')
    // Styles come from CSS below, not from whatever was pasted into the CMS
    track.removeAttr('style')
    imgs.each((__, img) => {
      $(img).removeAttr('style').attr('loading', 'lazy').attr('decoding', 'async').attr('draggable', 'false')
    })
    const caption = (track.attr('data-caption') ?? '').trim()
    const n = imgs.length
    track
      .attr('tabindex', '0')
      .attr('role', 'region')
      .attr('aria-roledescription', 'carousel')
      .attr('aria-label', caption ? `Photos: ${caption}` : 'Photos')
    track.wrap('<div class="cf-gallery"><div class="cf-gallery__viewport"></div></div>')
    const gallery = track.closest('.cf-gallery')
    track.after(
      `<button type="button" class="cf-gallery__btn cf-gallery__btn--prev" aria-label="Previous photo" disabled>${CHEVRON('M15 18l-6-6 6-6')}</button>` +
        `<button type="button" class="cf-gallery__btn cf-gallery__btn--next" aria-label="Next photo">${CHEVRON('M9 18l6-6-6-6')}</button>`,
    )
    const dots = Array.from({ length: n }, (__, k) =>
      `<button type="button" class="cf-gallery__dot${k === 0 ? ' is-on' : ''}" aria-label="Show photo ${k + 1} of ${n}"${k === 0 ? ' aria-current="true"' : ''}></button>`,
    ).join('')
    gallery.append(
      `<div class="cf-gallery__foot"><div class="cf-gallery__dots">${dots}</div>${caption ? `<span class="cf-gallery__cap">${esc(caption)}</span>` : ''}<span class="cf-gallery__live" aria-live="polite">Photo 1 of ${n}</span></div>`,
    )
  })

  $('head').append(`<style id="cf-carousel-css">${CSS}</style>`)
  $('body').append(`<script id="cf-carousel-js">${JS}</script>`)
}
