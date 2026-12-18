import { ACCENT, DOWN, MUTED, UP } from '@/lib/layers'
import type { LayerKey } from '@/lib/layers'
import { fmtPrice } from '@/lib/format'
import type { Setup, SmcAnalysis } from '@/smc'
import type { Frame } from './frame'

interface Props {
  a: SmcAnalysis
  f: Frame
  layers: ReadonlySet<LayerKey>
  setup: Setup | null
}

const colorOf = (dir: 'bull' | 'bear') => (dir === 'bull' ? UP : DOWN)

function Tag({ x, y, text, color, anchor = 'start' }: { x: number; y: number; text: string; color: string; anchor?: 'start' | 'middle' | 'end' }) {
  return (
    <text
      x={x}
      y={y}
      fill={color}
      fontSize={10}
      fontWeight={600}
      textAnchor={anchor}
      stroke="#0d1b2f"
      strokeWidth={3}
      strokeLinejoin="round"
      style={{ paintOrder: 'stroke', letterSpacing: '0.04em' }}
    >
      {text}
    </text>
  )
}

interface ZoneProps {
  f: Frame
  from: number
  to: number | null
  top: number
  bottom: number
  color: string
  label: string
  fillOpacity?: number
  dashed?: boolean
  dim?: boolean
}

function Zone({ f, from, to, top, bottom, color, label, fillOpacity = 0.16, dashed, dim }: ZoneProps) {
  const x1 = Math.max(f.x(from) - f.barW / 2, 0)
  const x2 = to === null ? f.plotW : Math.min(f.x(to) + f.barW / 2, f.plotW)
  if (x2 <= 0 || x1 >= f.plotW || x2 - x1 < 1) return null
  const y1 = f.y(top)
  const y2 = f.y(bottom)
  const h = Math.max(y2 - y1, 2)
  return (
    <g opacity={dim ? 0.6 : 1}>
      <rect x={x1} y={y1} width={x2 - x1} height={h} fill={color} fillOpacity={fillOpacity} stroke={color} strokeOpacity={0.7} strokeWidth={1} strokeDasharray={dashed ? '4 3' : undefined} />
      <Tag x={x1 + 4} y={y1 + 11} text={label} color={color} />
    </g>
  )
}

/** Smart-money concept overlays drawn on top of the candles. */
export function Overlays({ a, f, layers, setup }: Props) {
  const n = a.candles.length
  const on = (k: LayerKey) => layers.has(k)
  /** Only zones that overlap the visible price range, nearest to price first, so the chart stays readable. */
  const visibleZones = <T extends { top: number; bottom: number }>(zones: T[], max: number) =>
    zones
      .filter((z) => z.top > f.lo && z.bottom < f.hi)
      .sort((x, y) => Math.abs((x.top + x.bottom) / 2 - a.price) - Math.abs((y.top + y.bottom) / 2 - a.price))
      .slice(0, max)

  return (
    <g>
      {on('range') && a.range && (
        <g>
          {(() => {
            const r = a.range
            const x1 = Math.max(f.x(Math.min(r.highIndex, r.lowIndex)), 0)
            const w = f.plotW - x1
            if (w <= 0) return null
            return (
              <>
                <rect x={x1} y={f.y(r.high)} width={w} height={Math.max(f.y(r.eq) - f.y(r.high), 0)} fill={DOWN} fillOpacity={0.05} />
                <rect x={x1} y={f.y(r.eq)} width={w} height={Math.max(f.y(r.low) - f.y(r.eq), 0)} fill={UP} fillOpacity={0.05} />
                <line x1={x1} x2={f.plotW} y1={f.y(r.eq)} y2={f.y(r.eq)} stroke={MUTED} strokeOpacity={0.55} strokeDasharray="2 4" />
                <Tag x={f.plotW - 4} y={f.y(r.eq) - 4} text={`EQ ${fmtPrice(r.eq)}`} color={MUTED} anchor="end" />
              </>
            )
          })()}
        </g>
      )}

      {on('fvg') &&
        visibleZones(
          a.fvgs.filter((g) => g.status !== 'filled' && g.startIndex < f.endIdx),
          5,
        ).map((g) => (
            <Zone key={`fvg-${g.index}`} f={f} from={g.startIndex} to={null} top={g.top} bottom={g.bottom} color={colorOf(g.dir)} label="FVG" fillOpacity={g.status === 'partial' ? 0.1 : 0.17} dim={g.status === 'partial'} />
          ))}

      {on('ob') &&
        visibleZones(
          a.orderBlocks.filter((b) => b.status !== 'broken' && b.index < f.endIdx),
          4,
        ).map((b) => (
            <Zone key={`ob-${b.dir}-${b.index}`} f={f} from={b.index} to={null} top={b.top} bottom={b.bottom} color={colorOf(b.dir)} label={`${b.dir === 'bull' ? 'Bull' : 'Bear'} OB${b.withFvg ? ' + FVG' : ''}`} fillOpacity={b.status === 'fresh' ? 0.24 : 0.14} dim={b.status === 'tested'} />
          ))}

      {on('breaker') &&
        visibleZones(
          a.breakers.filter((b) => b.status !== 'invalid' && b.formedIndex < f.endIdx),
          3,
        ).map((b) => (
            <Zone key={`bb-${b.dir}-${b.originIndex}`} f={f} from={b.formedIndex} to={null} top={b.top} bottom={b.bottom} color={colorOf(b.dir)} label={`${b.dir === 'bull' ? 'Bull' : 'Bear'} Breaker`} fillOpacity={0.1} dashed />
          ))}

      {on('liquidity') &&
        a.pools
          .filter((p) => (p.sweptIndex ?? n) >= f.startIdx && p.level > f.lo && p.level < f.hi)
          .slice(-5)
          .map((p) => {
            const x1 = Math.max(f.x(p.indices[0]), 0)
            const x2 = p.swept && p.sweptIndex !== undefined ? f.x(p.sweptIndex) : f.plotW
            if (x2 <= x1) return null
            const y = f.y(p.level)
            return (
              <g key={`pool-${p.kind}-${p.indices[0]}`} opacity={p.swept ? 0.55 : 1}>
                <line x1={x1} x2={x2} y1={y} y2={y} stroke={ACCENT} strokeWidth={1} strokeDasharray="6 3" />
                <Tag x={x1 + 4} y={p.kind === 'EQH' ? y - 4 : y + 12} text={p.kind} color={ACCENT} />
              </g>
            )
          })}

      {on('sweeps') &&
        a.sweeps
          .filter((s) => s.index >= f.startIdx && s.index < f.endIdx)
          .slice(-6)
          .map((s) => {
            const x1 = Math.max(f.x(s.levelIndex), 0)
            const x2 = f.x(s.index)
            const y = f.y(s.level)
            const above = s.side === 'buyside'
            return (
              <g key={`sw-${s.side}-${s.index}`}>
                <line x1={x1} x2={x2} y1={y} y2={y} stroke={ACCENT} strokeWidth={1} strokeDasharray="1 3" />
                <circle cx={x2} cy={f.y(s.extreme)} r={2.5} fill={ACCENT} />
                <Tag x={x2} y={f.y(s.extreme) + (above ? -7 : 14)} text="SWEEP" color={ACCENT} anchor="middle" />
              </g>
            )
          })}

      {on('inducement') &&
        a.inducements.map((i) => {
          if (!(i.index < f.endIdx && (i.takenIndex ?? n) >= f.startIdx)) return null
          const x1 = Math.max(f.x(i.index), 0)
          const x2 = i.taken && i.takenIndex !== undefined ? f.x(i.takenIndex) : f.plotW
          const y = f.y(i.level)
          return (
            <g key={`idm-${i.poiIndex}-${i.index}`} opacity={i.taken ? 0.6 : 1}>
              <line x1={x1} x2={x2} y1={y} y2={y} stroke={MUTED} strokeWidth={1} strokeDasharray="1 3" />
              <Tag x={x1 + 4} y={i.dir === 'bull' ? y + 12 : y - 4} text={i.taken ? 'IDM taken' : 'IDM'} color={MUTED} />
            </g>
          )
        })}

      {on('structure') &&
        a.events
          .filter((e) => e.index >= f.startIdx && e.pivotIndex < f.endIdx)
          .map((e) => {
            const color = colorOf(e.dir)
            const x1 = Math.max(f.x(e.pivotIndex), 0)
            const x2 = f.x(e.index)
            const y = f.y(e.level)
            const mid = (x1 + x2) / 2
            return (
              <g key={`ev-${e.index}`}>
                <line x1={x1} x2={x2} y1={y} y2={y} stroke={color} strokeWidth={e.kind === 'CHoCH' ? 1.5 : 1} strokeDasharray={e.kind === 'CHoCH' ? undefined : '5 3'} strokeOpacity={0.9} />
                <Tag x={mid} y={e.dir === 'bull' ? y - 5 : y + 13} text={e.kind} color={color} anchor="middle" />
              </g>
            )
          })}

      {on('swings') &&
        a.pivots
          .filter((p) => p.label && p.index >= f.startIdx && p.index < f.endIdx)
          .map((p) => (
            <Tag key={`pv-${p.index}-${p.kind}`} x={f.x(p.index)} y={f.y(p.price) + (p.kind === 'high' ? -14 : 24)} text={p.label ?? ''} color={MUTED} anchor="middle" />
          ))}

      {on('setup') && setup && <SetupLines setup={setup} f={f} />}
    </g>
  )
}

function SetupLines({ setup, f }: { setup: Setup; f: Frame }) {
  const x1 = Math.max(f.x(setup.zoneIndex) - f.barW / 2, 0)
  const w = f.plotW - x1
  if (w <= 0) return null
  const ye = f.y(setup.entry)
  const ys = f.y(setup.stop)
  const y1 = f.y(setup.tp1)
  const y2 = f.y(setup.tp2)
  const rows = [
    { y: ye, color: ACCENT, label: `ENTRY ${fmtPrice(setup.entry)}`, dash: undefined },
    { y: ys, color: DOWN, label: `STOP ${fmtPrice(setup.stop)}`, dash: undefined },
    { y: y1, color: UP, label: `TP1 ${fmtPrice(setup.tp1)}  ${setup.rr1.toFixed(1)}R`, dash: undefined },
    { y: y2, color: UP, label: `TP2 ${fmtPrice(setup.tp2)}  ${setup.rr2.toFixed(1)}R`, dash: '4 3' },
  ]
  return (
    <g>
      <rect x={x1} y={Math.min(ye, ys)} width={w} height={Math.abs(ys - ye)} fill={DOWN} fillOpacity={0.045} />
      <rect x={x1} y={Math.min(ye, y1)} width={w} height={Math.abs(y1 - ye)} fill={UP} fillOpacity={0.045} />
      {rows.map((r) => (
        <g key={r.label}>
          <line x1={x1} x2={f.plotW} y1={r.y} y2={r.y} stroke={r.color} strokeWidth={1} strokeDasharray={r.dash} />
          <Tag x={f.plotW - 4} y={r.y - 4} text={r.label} color={r.color} anchor="end" />
        </g>
      ))}
    </g>
  )
}
