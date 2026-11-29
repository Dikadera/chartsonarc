import type { Candle, Pivot } from './types'

/** Wilder-smoothed ATR series. Early values use the running mean of true range. */
export function atrSeries(candles: Candle[], period = 14): number[] {
  const out: number[] = Array.from({ length: candles.length }, () => 0)
  let prev = 0
  for (let i = 0; i < candles.length; i++) {
    const c = candles[i]
    const tr =
      i === 0
        ? c.high - c.low
        : Math.max(c.high - c.low, Math.abs(c.high - candles[i - 1].close), Math.abs(c.low - candles[i - 1].close))
    if (i < period) {
      prev = (prev * i + tr) / (i + 1)
    } else {
      prev = (prev * (period - 1) + tr) / period
    }
    out[i] = prev
  }
  return out
}

/**
 * Fractal pivots. A pivot high needs a strictly lower high on its left and a
 * not-higher high on its right across `len` candles. A pivot is only known
 * (confirmed) `len` candles after it forms.
 */
export function findPivots(candles: Candle[], len: number): Pivot[] {
  const pivots: Pivot[] = []
  for (let i = len; i < candles.length - len; i++) {
    const c = candles[i]
    let isHigh = true
    let isLow = true
    for (let k = 1; k <= len; k++) {
      const l = candles[i - k]
      const r = candles[i + k]
      if (!(c.high > l.high) || !(c.high >= r.high)) isHigh = false
      if (!(c.low < l.low) || !(c.low <= r.low)) isLow = false
      if (!isHigh && !isLow) break
    }
    if (isHigh) pivots.push({ index: i, time: c.time, price: c.high, kind: 'high' })
    if (isLow) pivots.push({ index: i, time: c.time, price: c.low, kind: 'low' })
  }
  return pivots.sort((a, b) => a.index - b.index)
}

/** Label pivots HH/LH/HL/LL against the previous pivot of the same kind. */
export function labelPivots(pivots: Pivot[], tol: number): Pivot[] {
  let lastHigh: Pivot | undefined
  let lastLow: Pivot | undefined
  return pivots.map((p) => {
    const prev = p.kind === 'high' ? lastHigh : lastLow
    let label: Pivot['label']
    if (prev) {
      const diff = p.price - prev.price
      if (Math.abs(diff) <= tol) label = 'EQ'
      else if (p.kind === 'high') label = diff > 0 ? 'HH' : 'LH'
      else label = diff > 0 ? 'HL' : 'LL'
    }
    if (p.kind === 'high') lastHigh = p
    else lastLow = p
    return { ...p, label }
  })
}

export const confirmIndex = (p: Pivot, len: number) => p.index + len
