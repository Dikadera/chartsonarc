import type { Candle, Dir, Pivot, StructureEvent } from './types'

export interface StructureResult {
  events: StructureEvent[]
  trend: Dir | null
}

interface Level {
  price: number
  index: number
}

/**
 * Market structure from confirmed swing pivots, using the usual smart money definitions.
 * Only candle closes count; a wick through a level is a sweep, not a break.
 *
 * In an uptrend:
 *  - BOS: a close above the structural high, the top of the last impulse. A lower pullback
 *    high inside the retracement is internal and never counts.
 *  - CHoCH: a close below the protected low, the swing low that launched the last break.
 *    A pullback low formed after the high is not protected yet, so breaking it is not a CHoCH.
 * A downtrend is the mirror image.
 *
 * After every break the new protected level is the extreme that powered it, so structure
 * ratchets forward (HL after HL in an uptrend) instead of reacting to every small swing.
 */
export function analyzeStructure(candles: Candle[], pivots: Pivot[], len: number): StructureResult {
  const events: StructureEvent[] = []
  const byConfirm = new Map<number, Pivot[]>()
  for (const p of pivots) {
    const k = p.index + len
    const list = byConfirm.get(k)
    if (list) list.push(p)
    else byConfirm.set(k, [p])
  }

  let trend: Dir | null = null
  /** A close above this level is a bullish break */
  let up: Level | null = null
  /** A close below this level is a bearish break */
  let down: Level | null = null
  let lastBreak = -1

  for (let i = 0; i < candles.length; i++) {
    for (const p of byConfirm.get(i) ?? []) {
      const level = { price: p.price, index: p.index }
      if (p.kind === 'high') {
        if (trend === null) up = level
        // In an uptrend only a higher swing high replaces the structural high.
        else if (trend === 'bull' && p.index >= lastBreak && (!up || p.price > up.price)) up = level
      } else if (trend === null) down = level
      else if (trend === 'bear' && p.index >= lastBreak && (!down || p.price < down.price)) down = level
    }

    const close = candles[i].close

    if (up && close > up.price) {
      let origin: number = up.index
      for (let k = up.index; k <= i; k++) if (candles[k].low < candles[origin].low) origin = k
      events.push({
        kind: trend === 'bear' ? 'CHoCH' : 'BOS',
        dir: 'bull',
        level: up.price,
        pivotIndex: up.index,
        index: i,
        originIndex: origin,
      })
      trend = 'bull'
      down = { price: candles[origin].low, index: origin }
      up = null
      lastBreak = i
    } else if (down && close < down.price) {
      let origin: number = down.index
      for (let k = down.index; k <= i; k++) if (candles[k].high > candles[origin].high) origin = k
      events.push({
        kind: trend === 'bull' ? 'CHoCH' : 'BOS',
        dir: 'bear',
        level: down.price,
        pivotIndex: down.index,
        index: i,
        originIndex: origin,
      })
      trend = 'bear'
      up = { price: candles[origin].high, index: origin }
      down = null
      lastBreak = i
    }
  }
  return { events, trend }
}
