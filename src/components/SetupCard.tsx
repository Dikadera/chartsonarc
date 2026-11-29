import { useEffect, useState } from 'react'
import { fmtPrice, fmtUsd } from '@/lib/format'
import type { Setup } from '@/smc'

const STORAGE_KEY = 'chartsonarc:risk'

function useRiskInputs() {
  const [account, setAccount] = useState('1000')
  const [riskPct, setRiskPct] = useState('1')
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null') as { account?: string; riskPct?: string } | null
      if (saved?.account) setAccount(saved.account)
      if (saved?.riskPct) setRiskPct(saved.riskPct)
    } catch {
      // ignore corrupt saved value
    }
  }, [])
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ account, riskPct }))
    } catch {
      // storage can be unavailable in some in-app browsers; the inputs still work
    }
  }, [account, riskPct])
  return { account, setAccount, riskPct, setRiskPct }
}

const stateLabel: Record<Setup['state'], string> = {
  'in-zone': 'Price in zone',
  approaching: 'Approaching',
  pending: 'Waiting',
}

export function SetupCard({ setup, selected, onSelect, symbol }: { setup: Setup; selected: boolean; onSelect: () => void; symbol: string }) {
  const { account, setAccount, riskPct, setRiskPct } = useRiskInputs()
  const bull = setup.dir === 'bull'
  const accountNum = Number(account)
  const pctNum = Number(riskPct)
  const riskUsd = accountNum > 0 && pctNum > 0 ? (accountNum * pctNum) / 100 : 0
  const perUnit = Math.abs(setup.entry - setup.stop)
  const size = riskUsd > 0 && perUnit > 0 ? riskUsd / perUnit : 0

  return (
    <article
      className={`rounded-2xl border p-4 transition ${selected ? 'border-accent/60 bg-accent/[0.07]' : 'border-line bg-surface hover:bg-surface-strong'}`}
    >
      <button type="button" onClick={onSelect} aria-pressed={selected} className="flex w-full items-start justify-between gap-3 text-left">
        <div>
          <div className="flex items-center gap-2">
            <span className={`rounded-md px-1.5 py-0.5 text-[11px] font-bold uppercase tracking-wider ${bull ? 'bg-up/15 text-up' : 'bg-down/15 text-down'}`}>
              {bull ? 'Long' : 'Short'}
            </span>
            <span className="text-sm font-semibold text-ink">{setup.source}</span>
          </div>
          <div className="mt-1 text-xs text-subtle">{stateLabel[setup.state]}{setup.state !== 'in-zone' ? `, ${setup.distanceAtr.toFixed(1)} ATR away` : ''}</div>
        </div>
        <div className="text-right">
          <div className="display text-xl font-semibold leading-none text-ink">{setup.grade}</div>
          <div className="mt-1 text-[11px] tabular-nums text-subtle">{setup.score}/10</div>
        </div>
      </button>

      <dl className="mt-3 grid grid-cols-4 gap-2 text-center">
        {[
          { k: 'Entry', v: fmtPrice(setup.entry), c: 'text-ink' },
          { k: 'Stop', v: fmtPrice(setup.stop), c: 'text-down' },
          { k: 'TP1', v: fmtPrice(setup.tp1), c: 'text-up' },
          { k: 'TP2', v: fmtPrice(setup.tp2), c: 'text-up' },
        ].map((row) => (
          <div key={row.k} className="rounded-xl bg-bg/40 px-1 py-2">
            <dt className="text-[10px] font-semibold uppercase tracking-wider text-subtle">{row.k}</dt>
            <dd className={`mt-0.5 text-[11.5px] font-medium tabular-nums mono ${row.c}`}>{row.v}</dd>
          </div>
        ))}
      </dl>
      <div className="mt-2 flex justify-between text-xs tabular-nums text-muted">
        <span>
          TP1 {setup.rr1.toFixed(1)}R <span className="text-subtle">({setup.tp1Label})</span>
        </span>
        <span>TP2 {setup.rr2.toFixed(1)}R</span>
      </div>

      {selected && (
        <>
          <ul className="mt-3 space-y-1.5 border-t border-line pt-3 text-[12.5px] text-muted">
            {setup.reasons.map((r) => (
              <li key={r} className="flex gap-2">
                <span className="mt-[7px] size-1 shrink-0 rounded-full bg-accent" aria-hidden />
                {r}
              </li>
            ))}
          </ul>

          <div className="mt-3 rounded-xl bg-bg/40 p-3">
            <div className="label-caps mb-2">Position size</div>
            <div className="grid grid-cols-2 gap-2">
              <label className="text-xs text-subtle">
                Account size ($)
                <input
                  inputMode="decimal"
                  value={account}
                  onChange={(e) => setAccount(e.target.value.replace(/[^0-9.]/g, ''))}
                  className="mt-1 block h-10 w-full rounded-lg border border-line bg-surface px-2.5 text-sm tabular-nums text-ink outline-none focus:border-accent/60"
                />
              </label>
              <label className="text-xs text-subtle">
                Risk per trade (%)
                <input
                  inputMode="decimal"
                  value={riskPct}
                  onChange={(e) => setRiskPct(e.target.value.replace(/[^0-9.]/g, ''))}
                  className="mt-1 block h-10 w-full rounded-lg border border-line bg-surface px-2.5 text-sm tabular-nums text-ink outline-none focus:border-accent/60"
                />
              </label>
            </div>
            <div className="mt-2.5 flex items-baseline justify-between text-[13px] tabular-nums">
              <span className="text-subtle">Risking {fmtUsd(riskUsd)}</span>
              <span className="font-semibold text-ink">
                {size > 0 ? `${size.toLocaleString('en-US', { maximumFractionDigits: size < 1 ? 6 : 3 })} ${symbol}` : '--'}
              </span>
            </div>
            {size > 0 && <div className="mt-0.5 text-right text-[11px] tabular-nums text-subtle">Notional {fmtUsd(size * setup.entry)}</div>}
          </div>
        </>
      )}
    </article>
  )
}
