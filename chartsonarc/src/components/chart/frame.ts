export interface Frame {
  /** Width and height of the plotting area (excluding axes) */
  plotW: number
  plotH: number
  barW: number
  startIdx: number
  endIdx: number
  lo: number
  hi: number
  x: (index: number) => number
  y: (price: number) => number
}

export function makeFrame(args: {
  plotW: number
  plotH: number
  slots: number
  startIdx: number
  endIdx: number
  lo: number
  hi: number
}): Frame {
  const { plotW, plotH, slots, startIdx, endIdx, lo, hi } = args
  const barW = plotW / slots
  const span = hi - lo || 1
  return {
    plotW,
    plotH,
    barW,
    startIdx,
    endIdx,
    lo,
    hi,
    x: (i) => (i - startIdx + 0.5) * barW,
    y: (p) => ((hi - p) / span) * plotH,
  }
}

/** Round tick values to a readable step. */
export function niceTicks(lo: number, hi: number, target = 6): number[] {
  const span = hi - lo
  if (!(span > 0)) return []
  const raw = span / target
  const pow = 10 ** Math.floor(Math.log10(raw))
  const norm = raw / pow
  const step = (norm >= 5 ? 5 : norm >= 2 ? 2 : 1) * pow
  const ticks: number[] = []
  for (let v = Math.ceil(lo / step) * step; v <= hi; v += step) ticks.push(Number(v.toPrecision(12)))
  return ticks
}

export function fmtAxisTime(unixSeconds: number, granularity: number): string {
  const d = new Date(unixSeconds * 1000)
  if (granularity >= 86400) return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
  if (granularity >= 14400) return d.toLocaleString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false })
  return d.toLocaleString('en-US', { day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false })
}
