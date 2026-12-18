import { useMemo } from 'react'
import { fmtPrice } from '@/lib/format'
import type { SmcAnalysis } from '@/smc'

interface Item {
  index: number
  title: string
  detail: string
  tone: 'up' | 'down' | 'neutral'
}

function buildItems(a: SmcAnalysis): Item[] {
  const items: Item[] = []
  for (const e of a.events) {
    items.push({
      index: e.index,
      title: `${e.kind} ${e.dir === 'bull' ? 'bullish' : 'bearish'}`,
      detail: `Closed ${e.dir === 'bull' ? 'above' : 'below'} ${fmtPrice(e.level)}`,
      tone: e.dir === 'bull' ? 'up' : 'down',
    })
  }
  for (const s of a.sweeps) {
    items.push({
      index: s.index,
      title: `${s.side === 'buyside' ? 'Buyside' : 'Sellside'} sweep`,
      detail: `Wicked ${fmtPrice(s.extreme)} through ${fmtPrice(s.level)}${s.source === 'equal' ? ' (equal levels)' : ''}`,
      tone: s.side === 'buyside' ? 'down' : 'up',
    })
  }
  for (const b of a.orderBlocks) {
    items.push({
      index: b.breakIndex,
      title: `${b.dir === 'bull' ? 'Demand' : 'Supply'} order block`,
      detail: `${fmtPrice(b.bottom)} to ${fmtPrice(b.top)}, ${b.status}`,
      tone: b.dir === 'bull' ? 'up' : 'down',
    })
  }
  for (const b of a.breakers) {
    items.push({
      index: b.formedIndex,
      title: `${b.dir === 'bull' ? 'Bullish' : 'Bearish'} breaker`,
      detail: `${fmtPrice(b.bottom)} to ${fmtPrice(b.top)}, ${b.status}`,
      tone: b.dir === 'bull' ? 'up' : 'down',
    })
  }
  return items.sort((x, y) => y.index - x.index)
}

export function EventFeed({ analysis }: { analysis: SmcAnalysis }) {
  const all = useMemo(() => buildItems(analysis), [analysis])
  const shown = all.slice(0, 8)

  return (
    <section className="glass rounded-3xl p-5" aria-label="Recent events">
      <div className="flex items-baseline justify-between">
        <div className="label-caps">Recent events on this chart</div>
      </div>
      {shown.length === 0 ? (
        <p className="mt-3 text-sm text-muted">Nothing detected in this window yet.</p>
      ) : (
        <ul className="mt-3 divide-y divide-line">
          {shown.map((item) => {
            const c = analysis.candles[item.index]
            return (
              <li key={`${item.title}-${item.index}-${item.detail}`} className="flex items-center justify-between gap-4 py-2.5">
                <div className="flex min-w-0 items-center gap-2.5">
                  <span className={`size-2 shrink-0 rounded-full ${item.tone === 'up' ? 'bg-up' : item.tone === 'down' ? 'bg-down' : 'bg-subtle'}`} aria-hidden />
                  <div className="min-w-0">
                    <div className="truncate text-sm font-semibold text-ink">{item.title}</div>
                    <div className="truncate text-xs tabular-nums text-subtle">{item.detail}</div>
                  </div>
                </div>
                <div className="shrink-0 text-xs tabular-nums text-subtle mono">
                  {c ? new Date(c.time * 1000).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false }) : ''}
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
