import type { Candle, Fvg } from './types'

/**
 * Fair value gaps: three-candle imbalance where candle 1 and candle 3 do not
 * overlap. The gap must be at least `minGapAtr` x ATR to filter noise.
 * Fill state is wick-based: touched = partial, traded through = filled.
 */
export function findFvgs(candles: Candle[], atr: number[], minGapAtr = 0.15): Fvg[] {
  const out: Fvg[] = []
  for (let i = 2; i < candles.length; i++) {
    const c0 = candles[i - 2]
    const c1 = candles[i - 1]
    const c2 = candles[i]
    const minGap = atr[i] * minGapAtr

    if (c2.low > c0.high && c2.low - c0.high >= minGap && c1.close > c1.open) {
      out.push(trackFill({ dir: 'bull', top: c2.low, bottom: c0.high, startIndex: i - 2, index: i - 1, status: 'open' }, candles, i))
    } else if (c2.high < c0.low && c0.low - c2.high >= minGap && c1.close < c1.open) {
      out.push(trackFill({ dir: 'bear', top: c0.low, bottom: c2.high, startIndex: i - 2, index: i - 1, status: 'open' }, candles, i))
    }
  }
  return out
}

function trackFill(fvg: Fvg, candles: Candle[], from: number): Fvg {
  for (let j = from + 1; j < candles.length; j++) {
    const c = candles[j]
    if (fvg.dir === 'bull') {
      if (c.low <= fvg.bottom) return { ...fvg, status: 'filled', filledIndex: j }
      if (c.low < fvg.top) fvg = { ...fvg, status: 'partial' }
    } else {
      if (c.high >= fvg.top) return { ...fvg, status: 'filled', filledIndex: j }
      if (c.high > fvg.bottom) fvg = { ...fvg, status: 'partial' }
    }
  }
  return fvg
}
