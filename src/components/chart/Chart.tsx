import { useEffect, useMemo, useRef, useState } from 'react'
import { fmtPct, fmtPrice } from '@/lib/format'
import { ACCENT, BG, DOWN, MUTED, UP } from '@/lib/layers'
import type { LayerKey } from '@/lib/layers'
import type { Setup, SmcAnalysis } from '@/smc'
import { fmtAxisTime, makeFrame, niceTicks } from './frame'
import { Overlays } from './Overlays'

interface Props {
  analysis: SmcAnalysis
  layers: ReadonlySet<LayerKey>
  setup: Setup | null
  granularity: number
}

const AXIS_W = 70
const AXIS_H = 26
const MIN_BARS = 25
const defaultBars = () => (typeof window !== 'undefined' && window.innerWidth < 640 ? 70 : 110)

export function Chart({ analysis, layers, setup, granularity }: Props) {
  const wrapRef = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState({ w: 800, h: 480 })
  const [count, setCount] = useState(defaultBars)
  const [offset, setOffset] = useState(0)
  const [hover, setHover] = useState<{ idx: number; py: number } | null>(null)
  const drag = useRef<{ startX: number; startOffset: number } | null>(null)
  const pointers = useRef(new Map<number, { x: number; y: number }>())
  const pinch = useRef<{ dist: number; count: number } | null>(null)

  const candles = analysis.candles
  const n = candles.length

  useEffect(() => {
    const el = wrapRef.current
    if (!el) return
    const ro = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect
      setSize({ w: Math.max(width, 280), h: Math.max(height, 280) })
    })
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const eff = Math.min(Math.max(count, MIN_BARS), Math.max(n, MIN_BARS))
  const maxOffset = Math.max(0, n - Math.min(eff, n) + Math.floor(eff * 0.5))
  const off = Math.min(offset, maxOffset)

  // Wheel zoom needs a non-passive listener so the page does not scroll underneath.
  useEffect(() => {
    const el = wrapRef.current
    if (!el) return
    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      setCount((c) => Math.round(Math.min(Math.max(c * (e.deltaY > 0 ? 1.1 : 0.9), MIN_BARS), Math.min(Math.max(n, MIN_BARS), 400))))
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [n])

  const plotW = size.w - AXIS_W
  const plotH = size.h - AXIS_H
  const padBars = Math.round(eff * 0.14) + 6
  const slots = eff + padBars
  const endIdx = Math.max(Math.min(n - off, n), 1)
  const startIdx = Math.max(endIdx - eff, 0)

  const frame = useMemo(() => {
    let lo = Infinity
    let hi = -Infinity
    for (let i = startIdx; i < endIdx; i++) {
      if (candles[i].low < lo) lo = candles[i].low
      if (candles[i].high > hi) hi = candles[i].high
    }
    if (!Number.isFinite(lo) || !Number.isFinite(hi)) {
      lo = 0
      hi = 1
    }
    const span = hi - lo || hi * 0.01 || 1
    if (setup && layers.has('setup')) {
      for (const p of [setup.stop, setup.tp1]) {
        if (p > lo - span * 0.25 && p < hi + span * 0.25) {
          lo = Math.min(lo, p)
          hi = Math.max(hi, p)
        }
      }
    }
    const pad = (hi - lo) * 0.06
    return makeFrame({ plotW, plotH, slots, startIdx, endIdx, lo: lo - pad, hi: hi + pad })
  }, [candles, startIdx, endIdx, plotW, plotH, slots, setup, layers])

  const pointerDistance = () => {
    const [a, b] = [...pointers.current.values()]
    return Math.hypot(a.x - b.x, a.y - b.y)
  }
  const onPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId)
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (pointers.current.size === 2) {
      pinch.current = { dist: Math.max(pointerDistance(), 1), count: eff }
      drag.current = null
    } else {
      drag.current = { startX: e.clientX, startOffset: off }
    }
  }
  const onPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (pointers.current.has(e.pointerId)) pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (pinch.current && pointers.current.size === 2) {
      const ratio = pinch.current.dist / Math.max(pointerDistance(), 1)
      setCount(Math.round(Math.min(Math.max(pinch.current.count * ratio, MIN_BARS), Math.min(Math.max(n, MIN_BARS), 400))))
      return
    }
    const rect = e.currentTarget.getBoundingClientRect()
    const px = e.clientX - rect.left
    const py = e.clientY - rect.top
    if (drag.current) {
      const delta = Math.round((e.clientX - drag.current.startX) / frame.barW)
      setOffset(Math.min(Math.max(drag.current.startOffset + delta, 0), maxOffset))
    }
    const idx = Math.floor(px / frame.barW) + startIdx
    if (px >= 0 && px <= plotW && py >= 0 && py <= plotH && idx >= 0 && idx < n) setHover({ idx, py })
    else setHover(null)
  }
  const onPointerUp = (e: React.PointerEvent<SVGSVGElement>) => {
    pointers.current.delete(e.pointerId)
    pinch.current = null
    drag.current = null
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId)
  }

  const yTicks = niceTicks(frame.lo, frame.hi, Math.max(3, Math.floor(plotH / 70)))
  const xStep = Math.max(1, Math.round(eff / Math.max(3, Math.floor(plotW / 110))))
  const xTicks: number[] = []
  for (let i = startIdx; i < endIdx; i++) if ((n - 1 - i) % xStep === 0) xTicks.push(i)

  const shown = candles[hover?.idx ?? n - 1]
  const prevClose = candles[(hover?.idx ?? n - 1) - 1]?.close ?? shown?.open
  const change = shown && prevClose ? ((shown.close - prevClose) / prevClose) * 100 : 0
  const last = candles[n - 1]
  const lastY = last ? frame.y(last.close) : 0
  const lastUp = last ? last.close >= last.open : true

  return (
    <div ref={wrapRef} className="relative h-full min-h-[320px] w-full select-none overflow-hidden rounded-2xl">
      <svg
        width={size.w}
        height={size.h}
        className="block touch-pan-y cursor-crosshair"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onPointerLeave={() => setHover(null)}
        role="img"
        aria-label="Candlestick chart with smart money concept overlays"
      >
        <defs>
          <clipPath id="plot-clip">
            <rect x={0} y={0} width={plotW} height={plotH} />
          </clipPath>
        </defs>

        {yTicks.map((t) => (
          <g key={t}>
            <line x1={0} x2={plotW} y1={frame.y(t)} y2={frame.y(t)} stroke="white" strokeOpacity={0.05} />
            <text x={plotW + 8} y={frame.y(t) + 3.5} fill={MUTED} fontSize={10.5} className="mono">
              {fmtPrice(t)}
            </text>
          </g>
        ))}
        {xTicks.map((i) => (
          <g key={i}>
            <line x1={frame.x(i)} x2={frame.x(i)} y1={0} y2={plotH} stroke="white" strokeOpacity={0.035} />
            <text x={frame.x(i)} y={plotH + 17} fill={MUTED} fontSize={10.5} textAnchor="middle" className="mono">
              {fmtAxisTime(candles[i].time, granularity)}
            </text>
          </g>
        ))}

        <g clipPath="url(#plot-clip)">
          <Overlays a={analysis} f={frame} layers={layers} setup={setup} />

          {candles.slice(startIdx, endIdx).map((c, k) => {
            const i = startIdx + k
            const up = c.close >= c.open
            const color = up ? UP : DOWN
            const cx = frame.x(i)
            const bodyW = Math.max(frame.barW * 0.66, 1)
            const top = frame.y(Math.max(c.open, c.close))
            const bottom = frame.y(Math.min(c.open, c.close))
            return (
              <g key={c.time}>
                <line x1={cx} x2={cx} y1={frame.y(c.high)} y2={frame.y(c.low)} stroke={color} strokeWidth={1} />
                <rect x={cx - bodyW / 2} y={top} width={bodyW} height={Math.max(bottom - top, 1)} fill={color} fillOpacity={up ? 0.9 : 0.95} />
              </g>
            )
          })}

          {last && endIdx === n && (
            <line x1={0} x2={plotW} y1={lastY} y2={lastY} stroke={lastUp ? UP : DOWN} strokeOpacity={0.6} strokeDasharray="3 3" />
          )}

          {hover && (
            <g pointerEvents="none">
              <line x1={frame.x(hover.idx)} x2={frame.x(hover.idx)} y1={0} y2={plotH} stroke={ACCENT} strokeOpacity={0.35} />
              <line x1={0} x2={plotW} y1={hover.py} y2={hover.py} stroke={ACCENT} strokeOpacity={0.35} />
            </g>
          )}
        </g>

        {last && endIdx === n && (
          <g>
            <rect x={plotW} y={lastY - 10} width={AXIS_W} height={20} fill={lastUp ? UP : DOWN} />
            <text x={plotW + 8} y={lastY + 4} fill={BG} fontSize={11} fontWeight={700} className="mono">
              {fmtPrice(last.close)}
            </text>
          </g>
        )}
        {hover && (
          <g pointerEvents="none">
            <rect x={plotW} y={hover.py - 10} width={AXIS_W} height={20} fill={ACCENT} />
            <text x={plotW + 8} y={hover.py + 4} fill={BG} fontSize={11} fontWeight={700} className="mono">
              {fmtPrice(frame.hi - (hover.py / plotH) * (frame.hi - frame.lo))}
            </text>
          </g>
        )}
      </svg>

      {shown && (
        <div className="pointer-events-none absolute left-2 top-2 flex max-w-[calc(100%-80px)] flex-wrap items-center gap-x-3 gap-y-0.5 rounded-lg bg-bg/75 px-2 py-1 text-[11px] tabular-nums mono text-subtle">
          <span className="hidden sm:inline">{new Date(shown.time * 1000).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false })}</span>
          <span className="hidden sm:inline">O <b className="font-medium text-ink-2">{fmtPrice(shown.open)}</b></span>
          <span className="hidden sm:inline">H <b className="font-medium text-ink-2">{fmtPrice(shown.high)}</b></span>
          <span className="hidden sm:inline">L <b className="font-medium text-ink-2">{fmtPrice(shown.low)}</b></span>
          <span>C <b className="font-medium text-ink-2">{fmtPrice(shown.close)}</b></span>
          <span className={change >= 0 ? 'text-up' : 'text-down'}>{fmtPct(change)}</span>
        </div>
      )}

      <div className="absolute bottom-8 left-3 flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => {
            setOffset(0)
            setCount(defaultBars())
          }}
          className="glass min-h-8 rounded-full px-3 text-[11px] font-semibold text-muted transition hover:bg-surface-strong hover:text-ink"
        >
          Reset view
        </button>
        <span className="hidden text-[11px] text-subtle sm:inline">Drag to pan, scroll to zoom</span>
      </div>
    </div>
  )
}
