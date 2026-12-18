import { TrendingDown, TrendingUp, Minus } from 'lucide-react'
import { fmtPrice } from '@/lib/format'
import type { SmcAnalysis } from '@/smc'

export function BiasCard({ a }: { a: SmcAnalysis }) {
  const trend = a.trend
  const Icon = trend === 'bull' ? TrendingUp : trend === 'bear' ? TrendingDown : Minus
  const tone = trend === 'bull' ? 'text-up' : trend === 'bear' ? 'text-down' : 'text-muted'
  const range = a.range
  const pos = range ? Math.min(Math.max(range.position, 0), 1) : 0.5

  return (
    <section className="glass rounded-3xl p-5" aria-label="Market bias">
      <div className="flex items-center justify-between">
        <div>
          <div className="label-caps">Structure bias</div>
          <div className={`display mt-1 flex items-center gap-2 text-2xl font-semibold ${tone}`}>
            <Icon size={22} aria-hidden />
            {trend === 'bull' ? 'Bullish' : trend === 'bear' ? 'Bearish' : 'Undecided'}
          </div>
        </div>
        {range && (
          <div className="text-right">
            <div className="label-caps">Price is in</div>
            <div className="mt-1 text-sm font-semibold capitalize text-ink">{range.zone}</div>
          </div>
        )}
      </div>

      {range && (
        <div className="mt-4">
          <div className="relative h-2 overflow-hidden rounded-full bg-surface-strong">
            <div className="absolute inset-y-0 left-0 w-1/2 bg-up/25" />
            <div className="absolute inset-y-0 right-0 w-1/2 bg-down/25" />
            <div className="absolute inset-y-[-3px] w-0.5 bg-ink/50" style={{ left: '50%' }} />
            <div className="absolute top-1/2 size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-bg bg-accent" style={{ left: `${pos * 100}%` }} />
          </div>
          <div className="mt-1.5 flex justify-between text-[11px] tabular-nums text-subtle mono">
            <span>{fmtPrice(range.low)}</span>
            <span>EQ {fmtPrice(range.eq)}</span>
            <span>{fmtPrice(range.high)}</span>
          </div>
        </div>
      )}

      <ul className="mt-4 space-y-2 text-[13px] leading-relaxed text-muted text-pretty">
        {a.narrative.map((line) => (
          <li key={line} className="flex gap-2">
            <span className="mt-2 size-1 shrink-0 rounded-full bg-subtle" aria-hidden />
            <span>{line}</span>
          </li>
        ))}
      </ul>
    </section>
  )
}
