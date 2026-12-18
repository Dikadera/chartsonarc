import { RefreshCw } from 'lucide-react'
import { useEffect, useState } from 'react'
import { PRODUCTS, TIMEFRAMES } from '@/hooks/useCandles'
import { fmtPct, fmtPrice, timeAgo } from '@/lib/format'

interface Props {
  product: string
  granularity: number
  onProduct: (id: string) => void
  onGranularity: (g: number) => void
  price: number | null
  changePct: number | null
  status: 'loading' | 'ready' | 'error'
  updatedAt: number | null
  source: string
  onRefresh: () => void
}

function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`min-h-9 shrink-0 rounded-full px-3.5 text-[13px] font-semibold transition active:scale-[0.97] ${
        active ? 'bg-accent text-bg' : 'text-muted hover:bg-surface-strong hover:text-ink'
      }`}
    >
      {children}
    </button>
  )
}

export function MarketBar({ product, granularity, onProduct, onGranularity, price, changePct, status, updatedAt, source, onRefresh }: Props) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [])
  const age = updatedAt ? (now - updatedAt) / 1000 : null
  const stale = age !== null && age > 40

  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <div className="label-caps">{PRODUCTS.find((p) => p.id === product)?.name ?? product} / {source === 'Binance' ? 'USDT' : 'USD'}</div>
        <div className="flex items-baseline gap-3">
          <span className="display text-[34px] font-semibold leading-none tabular-nums text-ink sm:text-[40px]">
            {price !== null ? fmtPrice(price) : '--'}
          </span>
          {changePct !== null && (
            <span className={`text-sm font-semibold tabular-nums ${changePct >= 0 ? 'text-up' : 'text-down'}`}>{fmtPct(changePct)}</span>
          )}
        </div>
        <div className="mt-1.5 flex items-center gap-2 text-xs text-subtle">
          <span
            className={`inline-block size-1.5 rounded-full ${status === 'error' ? 'bg-down' : stale ? 'bg-subtle' : 'bg-up'}`}
            aria-hidden
          />
          {status === 'loading' && 'Loading market data'}
          {status === 'error' && 'Market data unavailable'}
          {status === 'ready' && (age !== null ? `${source}, updated ${timeAgo(age)}` : source)}
          <button
            type="button"
            onClick={onRefresh}
            className="grid size-7 place-items-center rounded-full text-subtle transition hover:bg-surface-strong hover:text-ink"
            aria-label="Refresh market data"
          >
            <RefreshCw size={13} />
          </button>
        </div>
      </div>

      <div className="flex min-w-0 flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
        <div className="glass no-scrollbar flex max-w-full items-center gap-0.5 self-start overflow-x-auto rounded-full p-1" role="group" aria-label="Market">
          {PRODUCTS.map((p) => (
            <Chip key={p.id} active={p.id === product} onClick={() => onProduct(p.id)}>
              {p.label}
            </Chip>
          ))}
        </div>
        <div className="glass no-scrollbar flex max-w-full items-center gap-0.5 self-start overflow-x-auto rounded-full p-1" role="group" aria-label="Timeframe">
          {TIMEFRAMES.map((t) => (
            <Chip key={t.label} active={t.granularity === granularity} onClick={() => onGranularity(t.granularity)}>
              {t.label}
            </Chip>
          ))}
        </div>
      </div>
    </div>
  )
}
