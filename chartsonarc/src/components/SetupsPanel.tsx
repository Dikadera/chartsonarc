import type { SmcAnalysis } from '@/smc'
import { SetupCard } from './SetupCard'

interface Props {
  analysis: SmcAnalysis
  symbol: string
  selectedId: string | null
  onSelect: (id: string) => void
}

export function SetupsPanel({ analysis: a, symbol, selectedId, onSelect }: Props) {
  return (
    <section className="glass rounded-3xl p-5" aria-label="Trade setups">
      <div className="label-caps">Trade setups</div>
      <div className="display mt-1 text-lg font-semibold text-ink">
        {a.setups.length} ranked idea{a.setups.length === 1 ? '' : 's'}
      </div>

      {a.setups.length > 0 ? (
        <div className="mt-4 space-y-3">
          {a.setups.map((s) => (
            <SetupCard key={s.id} setup={s} selected={s.id === selectedId} onSelect={() => onSelect(s.id)} symbol={symbol} />
          ))}
          <p className="text-[11px] leading-relaxed text-subtle">
            Ideas are generated from structure, liquidity and imbalance on this timeframe. They are analysis, not financial advice.
          </p>
        </div>
      ) : (
        <p className="mt-4 text-sm leading-relaxed text-muted">
          No clean setup right now. Nothing aligned with the trend sits close enough to price with at least 1.5R to the first target. Check another market or timeframe.
        </p>
      )}
    </section>
  )
}
