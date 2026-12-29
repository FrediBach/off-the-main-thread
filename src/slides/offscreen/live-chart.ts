export interface ChartColours {
  line: string
  grid: string
  text: string
}

const SERIES = ['Requests', 'Latency', 'CPU', 'Errors']
const WINDOW = 6000

const signal = (series: number, time: number) => {
  const t = time / 1000 + series * 40
  const wave = Math.sin(t * (1.1 + series * 0.35)) * 0.28 + Math.sin(t * 3.7 + series) * 0.13 + Math.sin(t * 9.1) * 0.05
  return 0.5 + wave
}

/** A scrolling chart that runs unchanged on either thread. */
export class LiveChart {
  private raf = 0
  private frames: number[] | null = null
  private context: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D

  constructor(
    private canvas: HTMLCanvasElement | OffscreenCanvas,
    private ratio: number,
    private colours: ChartColours,
  ) {
    this.context = canvas.getContext('2d') as CanvasRenderingContext2D
    this.loop = this.loop.bind(this)
    this.raf = requestAnimationFrame(this.loop)
  }

  resize(width: number, height: number, ratio: number) {
    this.canvas.width = width
    this.canvas.height = height
    this.ratio = ratio
  }

  setColours(colours: ChartColours) {
    this.colours = colours
  }

  startRecording() {
    this.frames = []
  }

  /** Absolute times at which a frame was drawn since startRecording(). */
  stopRecording(): number[] {
    const frames = this.frames ?? []
    this.frames = null
    return frames
  }

  destroy() {
    cancelAnimationFrame(this.raf)
  }

  private loop() {
    const now = performance.timeOrigin + performance.now()
    this.draw(now)
    this.frames?.push(now)
    this.raf = requestAnimationFrame(this.loop)
  }

  private draw(now: number) {
    const { context: c, ratio, colours } = this
    const { width, height } = this.canvas
    const left = 84 * ratio
    const plot = width - left
    const row = height / SERIES.length
    c.clearRect(0, 0, width, height)
    c.font = `${13 * ratio}px sans-serif`
    c.textBaseline = 'middle'
    c.lineWidth = ratio

    c.strokeStyle = colours.grid
    c.beginPath()
    for (let tick = Math.ceil((now - WINDOW) / 1000) * 1000; tick < now; tick += 1000) {
      const x = left + ((tick - now + WINDOW) / WINDOW) * plot
      c.moveTo(x, 0)
      c.lineTo(x, height)
    }
    c.stroke()

    SERIES.forEach((name, series) => {
      const top = series * row
      c.fillStyle = colours.text
      c.fillText(name, 0, top + row / 2)
      c.strokeStyle = colours.line
      c.lineWidth = 2 * ratio
      c.lineJoin = 'round'
      c.beginPath()
      for (let x = 0; x <= plot; x += 2 * ratio) {
        const y = top + row * (0.92 - signal(series, now - WINDOW + (x / plot) * WINDOW) * 0.84)
        c.lineTo(left + x, y)
      }
      c.stroke()
    })
  }
}
