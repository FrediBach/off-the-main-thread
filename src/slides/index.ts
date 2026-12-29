import type { Chapter, SlideDef, SlideMeta } from '@/lib/bench/types'
import { meta as joinSlide } from './join/meta'
import { meta as chatSlide } from './chat/meta'
import { meta as filterSlide } from './filter/meta'
import { meta as masonrySlide } from './masonry/meta'
import { meta as virtualSlide } from './virtual/meta'
import { meta as yieldSlide } from './yield/meta'
import { meta as autosaveSlide } from './autosave/meta'
import { meta as feedbackSlide } from './feedback/meta'
import { meta as commentsSlide } from './comments/meta'
import { meta as widgetsSlide } from './widgets/meta'
import { meta as spotlightSlide } from './spotlight/meta'
import { meta as loaderSlide } from './loader/meta'
import { meta as scrollingSlide } from './scrolling/meta'
import { meta as csvSlide } from './csv/meta'
import { meta as jsonSlide } from './json/meta'
import { meta as ndjsonSlide } from './ndjson/meta'
import { meta as searchSlide } from './search/meta'
import { meta as transferSlide } from './transfer/meta'
import { meta as decodeSlide } from './decode/meta'
import { meta as poolSlide } from './pool/meta'
import { meta as batchingSlide } from './batching/meta'
import { meta as offscreenSlide } from './offscreen/meta'
import { meta as sharedSlide } from './shared/meta'
import { meta as backpressureSlide } from './backpressure/meta'
import { meta as cancellationSlide } from './cancellation/meta'
import { meta as totalsSlide } from './totals/meta'
import { meta as indexAheadSlide } from './index-ahead/meta'
import { meta as viewerSlide } from './viewer/meta'
import { meta as intentSlide } from './intent/meta'
import { meta as splittingSlide } from './splitting/meta'
import { meta as waterfallSlide } from './waterfall/meta'
import { meta as heroSlide } from './hero/meta'
import { meta as stabilitySlide } from './stability/meta'
import { meta as historySlide } from './history/meta'
import { meta as allocationsSlide } from './allocations/meta'
import { meta as visibilitySlide } from './visibility/meta'
import { meta as blurSlide } from './blur/meta'
import { meta as vectorsSlide } from './vectors/meta'
import { meta as boundarySlide } from './boundary/meta'
import { meta as heatmapSlide } from './heatmap/meta'
import { meta as graphSlide } from './graph/meta'
import { meta as scatterSlide } from './scatter/meta'

function entry(meta: SlideMeta, load: () => Promise<SlideDef>) {
  return { ...meta, load }
}

/** Only the table of contents, reference data and prompts are needed at startup. */
export const slides = [
  entry(joinSlide, () => import('./join').then((m) => m.joinSlide)),
  entry(chatSlide, () => import('./chat').then((m) => m.chatSlide)),
  entry(filterSlide, () => import('./filter').then((m) => m.filterSlide)),
  entry(masonrySlide, () => import('./masonry').then((m) => m.masonrySlide)),
  entry(virtualSlide, () => import('./virtual').then((m) => m.virtualSlide)),
  entry(yieldSlide, () => import('./yield').then((m) => m.yieldSlide)),
  entry(autosaveSlide, () => import('./autosave').then((m) => m.autosaveSlide)),
  entry(feedbackSlide, () => import('./feedback').then((m) => m.feedbackSlide)),
  entry(commentsSlide, () => import('./comments').then((m) => m.commentsSlide)),
  entry(widgetsSlide, () => import('./widgets').then((m) => m.widgetsSlide)),
  entry(spotlightSlide, () => import('./spotlight').then((m) => m.spotlightSlide)),
  entry(loaderSlide, () => import('./loader').then((m) => m.loaderSlide)),
  entry(scrollingSlide, () => import('./scrolling').then((m) => m.scrollingSlide)),
  entry(csvSlide, () => import('./csv').then((m) => m.csvSlide)),
  entry(jsonSlide, () => import('./json').then((m) => m.jsonSlide)),
  entry(ndjsonSlide, () => import('./ndjson').then((m) => m.ndjsonSlide)),
  entry(searchSlide, () => import('./search').then((m) => m.searchSlide)),
  entry(transferSlide, () => import('./transfer').then((m) => m.transferSlide)),
  entry(decodeSlide, () => import('./decode').then((m) => m.decodeSlide)),
  entry(poolSlide, () => import('./pool').then((m) => m.poolSlide)),
  entry(batchingSlide, () => import('./batching').then((m) => m.batchingSlide)),
  entry(offscreenSlide, () => import('./offscreen').then((m) => m.offscreenSlide)),
  entry(sharedSlide, () => import('./shared').then((m) => m.sharedSlide)),
  entry(backpressureSlide, () => import('./backpressure').then((m) => m.backpressureSlide)),
  entry(cancellationSlide, () => import('./cancellation').then((m) => m.cancellationSlide)),
  entry(totalsSlide, () => import('./totals').then((m) => m.totalsSlide)),
  entry(indexAheadSlide, () => import('./index-ahead').then((m) => m.indexAheadSlide)),
  entry(viewerSlide, () => import('./viewer').then((m) => m.viewerSlide)),
  entry(intentSlide, () => import('./intent').then((m) => m.intentSlide)),
  entry(splittingSlide, () => import('./splitting').then((m) => m.splittingSlide)),
  entry(waterfallSlide, () => import('./waterfall').then((m) => m.waterfallSlide)),
  entry(heroSlide, () => import('./hero').then((m) => m.heroSlide)),
  entry(stabilitySlide, () => import('./stability').then((m) => m.stabilitySlide)),
  entry(historySlide, () => import('./history').then((m) => m.historySlide)),
  entry(allocationsSlide, () => import('./allocations').then((m) => m.allocationsSlide)),
  entry(visibilitySlide, () => import('./visibility').then((m) => m.visibilitySlide)),
  entry(blurSlide, () => import('./blur').then((m) => m.blurSlide)),
  entry(vectorsSlide, () => import('./vectors').then((m) => m.vectorsSlide)),
  entry(boundarySlide, () => import('./boundary').then((m) => m.boundarySlide)),
  entry(heatmapSlide, () => import('./heatmap').then((m) => m.heatmapSlide)),
  entry(graphSlide, () => import('./graph').then((m) => m.graphSlide)),
  entry(scatterSlide, () => import('./scatter').then((m) => m.scatterSlide)),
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
