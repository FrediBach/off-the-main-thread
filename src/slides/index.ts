import type { Chapter, SlideDef } from '@/lib/bench/types'
import { autosaveSlide } from './autosave'
import { batchingSlide } from './batching'
import { blurSlide } from './blur'
import { boundarySlide } from './boundary'
import { chatSlide } from './chat'
import { commentsSlide } from './comments'
import { csvSlide } from './csv'
import { decodeSlide } from './decode'
import { filterSlide } from './filter'
import { graphSlide } from './graph'
import { heatmapSlide } from './heatmap'
import { indexAheadSlide } from './index-ahead'
import { intentSlide } from './intent'
import { joinSlide } from './join'
import { jsonSlide } from './json'
import { loaderSlide } from './loader'
import { masonrySlide } from './masonry'
import { ndjsonSlide } from './ndjson'
import { offscreenSlide } from './offscreen'
import { poolSlide } from './pool'
import { scatterSlide } from './scatter'
import { scrollingSlide } from './scrolling'
import { searchSlide } from './search'
import { sharedSlide } from './shared'
import { spotlightSlide } from './spotlight'
import { totalsSlide } from './totals'
import { transferSlide } from './transfer'
import { vectorsSlide } from './vectors'
import { viewerSlide } from './viewer'
import { virtualSlide } from './virtual'
import { widgetsSlide } from './widgets'
import { yieldSlide } from './yield'

/** Presentation order. */
export const slides: SlideDef[] = [
  joinSlide,
  chatSlide,
  filterSlide,
  masonrySlide,
  virtualSlide,
  yieldSlide,
  autosaveSlide,
  commentsSlide,
  widgetsSlide,
  spotlightSlide,
  loaderSlide,
  scrollingSlide,
  csvSlide,
  jsonSlide,
  ndjsonSlide,
  searchSlide,
  transferSlide,
  decodeSlide,
  poolSlide,
  batchingSlide,
  offscreenSlide,
  sharedSlide,
  totalsSlide,
  indexAheadSlide,
  viewerSlide,
  intentSlide,
  blurSlide,
  vectorsSlide,
  boundarySlide,
  heatmapSlide,
  graphSlide,
  scatterSlide,
]

export const chapters: Chapter[] = [...new Set(slides.map((slide) => slide.chapter))]

export interface Page {
  id: string
  chapter: string
  title: string
}

export const skillPage: Page = {
  id: 'performance-skill',
  chapter: 'For agents',
  title: 'Everything in this deck as a skill for your agent',
}

/** All stops in the deck: the slides, then the skill made from their prompts. */
export const pages: Page[] = [...slides, skillPage]
