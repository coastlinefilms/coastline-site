import { SITE } from '@/lib/render/util'

export const runtime = 'nodejs'
export const dynamic = 'force-static'

// /llms.txt (Nov 2026 AI visibility audit): a plain-language summary of the business for
// AI assistants and crawlers. Facts only, matching the site. Update it when prices,
// services, service areas or contact details change. No street address on purpose.
const BODY = `# Coastline Films

> Video, photo and growth for brands across Canada and beyond. Coastline Films Corp. is a premium video and photo production company, founded in 2020 and based in Squamish, British Columbia, with crews working across BC and Ontario. Outdoor, commercial and corporate video production: brand films, commercials, campaigns, documentary and monthly content retainers. Website: coastlinefilms.ca. Not affiliated with other companies using the Coastline Films name outside Canada.

## At a glance
- 140+ clients served, 34M+ views generated, 10+ years of experience.
- Rated 5.0 on Google: https://share.google/Eaw3GzggvqPVFXB1r
- Shot on a full cinema camera package.

## Services
- Monthly Content Retainer: one planned shoot a month with 6 to 12 vertical reels and 15 to 25 edited photos, ready to post. Includes creative direction (concepts, shot lists, locations, scheduling), the same crew every month and category exclusivity (no direct competitors). From $1,800/month CAD. ${SITE}/monthly-content-retainer
- One-off productions: brand films, commercials, campaigns and documentary, planned, shot and finished start to finish, with cut-downs for every social channel. Custom quote. ${SITE}/video-production
- Growth Partner: content plus the growth system around it (social, paid ads and sales funnel) for a small number of brands. Scoped on a discovery call. ${SITE}/contact
- Video production cost calculator: ${SITE}/video-production-cost-calculator

## Who we work with
Brands that sell on trust and visuals: custom home builders, resorts and hospitality, tourism boards, outdoor and lifestyle brands, consumer products, mining and resource companies, and professional services.

## Specialties
Brand films, commercial and campaign work, tourism and hospitality, real estate and property, documentary and long-form.

## Where we work
British Columbia: Squamish, Whistler, Vancouver, North Vancouver, West Vancouver, Sunshine Coast, Vancouver Island (Victoria, Tofino, Ucluelet, Nanaimo).
Ontario: Muskoka and Toronto.
We travel for work across Canada.

## Selected clients
Toyota Canada, White Claw, National Geographic x Maple Leaf Adventures, Contiki, HeyGen, Sea-Doo, Nautique, Squamish Nation, Rentals.ca, Tourism New Brunswick, Black Rock Resort (Ucluelet), Muskoka Sauna Co., The Kee to Bala, Bredin Brothers, HLD Muskoka, Pride Marine Group, Muskoka Forever, Outbound Station, Happy Dad.

## Team
Jacob DeGrace (founder, director, cinematographer, editor), Pierre-Luc Arseneau (director of photography), Brodie DeGrace (photographer, underwater cinematography).

## Contact
Email: jacob@coastlinefilms.ca
Free 15-minute discovery call: ${SITE}/contact

## Key pages
- Home: ${SITE}/
- Work: ${SITE}/work
- About: ${SITE}/about
- Monthly content retainer: ${SITE}/monthly-content-retainer
- Video production: ${SITE}/video-production
- Squamish and Sea to Sky video production: ${SITE}/squamish-videographer
- Muskoka and Toronto video production: ${SITE}/muskoka-toronto-videographer
- Video production cost calculator: ${SITE}/video-production-cost-calculator
- Field Notes (journal): ${SITE}/blog
- Video production cost in Vancouver (2026): ${SITE}/blog/video-production-cost-vancouver
- Corporate video production cost in Vancouver: ${SITE}/blog/corporate-video-production-cost-vancouver
- Video production cost in Ontario (2026): ${SITE}/blog/video-production-cost-ontario
- Videography for custom home builders: ${SITE}/blog/videography-custom-home-builders
- Mining video production in BC: ${SITE}/blog/mining-video-production-bc

## Elsewhere
- Instagram: https://www.instagram.com/coastlinefilms
- Vimeo: https://vimeo.com/coastlinefilmsca
- LinkedIn: https://www.linkedin.com/company/coastlinefilms
- Clutch: https://clutch.co/profile/coastline-films
`

export async function GET() {
  return new Response(BODY, {
    headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'public, max-age=0, s-maxage=86400' },
  })
}
