import { expose } from '@/lib/worker-server'
import { type ChartColours, LiveChart } from './live-chart'

let chart: LiveChart

const api = {
  start({ canvas, ratio, colours }: { canvas: OffscreenCanvas; ratio: number; colours: ChartColours }) {
    chart = new LiveChart(canvas, ratio, colours)
  },
  resize: ({ width, height, ratio }: { width: number; height: number; ratio: number }) => chart.resize(width, height, ratio),
  setColours: (colours: ChartColours) => chart.setColours(colours),
  startRecording: (_: null) => chart.startRecording(),
  stopRecording: (_: null) => chart.stopRecording(),
}

export type ChartApi = typeof api
expose(api)
