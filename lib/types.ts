export type Img = { url: string; alt?: string | null; srcset?: string | null } | null

export type Project = {
  id: string
  slug: string
  name: string
  client: string | null
  project_type: string | null
  brief: string | null
  outcome: string | null
  featured: boolean
  sort_order: number | null
  header: Img
  logo: Img
  thumbnail: Img
  hover_video_url: string | null
  hero_video: string | null
  video_2: string | null
  video_3: string | null
  gallery: Img[]
  director: string | null
  dop: string | null
  producer: string | null
  edit: string | null
  colour: string | null
  sound: string | null
  seo_title: string | null
  meta_description: string | null
  status: 'draft' | 'published'
  published_at: string | null
  created_at: string
  updated_at: string
  webflow_id: string | null
}

export type Post = {
  id: string
  slug: string
  name: string
  excerpt: string | null
  seo_title: string | null
  meta_description: string | null
  target_keyword: string | null
  category: string | null
  author: string | null
  reading_time_minutes: number | null
  publish_date: string | null
  hero_image: Img
  og_image: Img
  og_image_caption: string | null
  vimeo_id: string | null
  body_part_1: string | null
  body_part_2: string | null
  body_part_3: string | null
  section_image_1: Img
  section_image_1_caption: string | null
  section_image_2: Img
  section_image_2_caption: string | null
  legacy_body: string | null
  review_notes: string | null
  related_project_id: string | null
  related_post_ids: string[]
  journal_featured: boolean
  status: 'draft' | 'published'
  published_at: string | null
  created_at: string
  updated_at: string
  webflow_id: string | null
}

/**
 * The Forecast: the monthly "what's on in BC" series. Posts in this category always sit at the
 * bottom of Field Notes, are never the featured post or a strip frame, and never appear in
 * "You may also like" on other posts (Dec 2026).
 */
export const FORECAST_CATEGORY = 'The Forecast'
const cat = (p: { category: string | null }) => (p.category ?? '').trim().toLowerCase()
export const isForecast = (p: { category: string | null }) => cat(p) === FORECAST_CATEGORY.toLowerCase()

/**
 * The other agent-written Field Notes series (Dec 2026):
 *   The Brief    free-value guides for business owners. "Buyer Guide" is the same series under its old name.
 *   The Lineup   the month in action sports.
 *   Field Study  one outdoor brand campaign, taken apart.
 * The Lineup and Field Study sort by date like any post, but are never the featured post, and only
 * fill strip frames the crew's own stories leave empty.
 */
export const BRIEF_CATEGORY = 'The Brief'
export const LINEUP_CATEGORY = 'The Lineup'
export const FIELD_STUDY_CATEGORY = 'Field Study'
export const isBrief = (p: { category: string | null }) => cat(p) === 'the brief' || cat(p) === 'buyer guide'
export const isCultureSeries = (p: { category: string | null }) =>
  cat(p) === LINEUP_CATEGORY.toLowerCase() || cat(p) === FIELD_STUDY_CATEGORY.toLowerCase()
/** Any post the Field Notes agent may write: The Forecast, The Brief, The Lineup, Field Study. */
export const isAgentSeries = (p: { category: string | null }) => isForecast(p) || isBrief(p) || isCultureSeries(p)

export const BLOG_CATEGORIES = [
  'Project Breakdown',
  BRIEF_CATEGORY,
  'Buyer Guide',
  'Behind the Scenes',
  LINEUP_CATEGORY,
  FIELD_STUDY_CATEGORY,
  FORECAST_CATEGORY,
] as const
export const PROJECT_TYPES = ['Commercial', 'Social Campaign', 'Brand Documentary', 'Tourism & Hospitality'] as const
