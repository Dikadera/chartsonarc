import type { Candle, Dir, Pivot, StructureEvent } from './types'

export interface StructureResult {
  events: StructureEvent[]
  trend: Dir | null
}

/**
 * Market structure from confirmed swing pivots.
 *
 * A close through the latest swing high/low is a break of structure (BOS) when
 * it continues the current trend and a change of character (CHoCH) when it
 * flips it. Wicks never count: only closes.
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
  let activeHigh: Pivot | null = null
  let activeLow: Pivot | null = null

  for (let i = 0; i < candles.length; i++) {
    for (const p of byConfirm.get(i) ?? []) {
      if (p.kind === 'high') activeHigh = p
      else activeLow = p
    }
    const close = candles[i].close

    if (activeHigh && close > activeHigh.price) {
      const kind = trend === 'bear' ? 'CHoCH' : 'BOS'
      let origin = activeHigh.index
      for (let k = activeHigh.index; k <= i; k++) if (candles[k].low < candles[origin].low) origin = k
      events.push({
        kind,
        dir: 'bull',
        level: activeHigh.price,
        pivotIndex: activeHigh.index,
        index: i,
        originIndex: origin,
      })
      trend = 'bull'
      activeHigh = null
    } else if (activeLow && close < activeLow.price) {
      const kind = trend === 'bull' ? 'CHoCH' : 'BOS'
      let origin = activeLow.index
      for (let k = activeLow.index; k <= i; k++) if (candles[k].high > candles[origin].high) origin = k
      events.push({
        kind,
        dir: 'bear',
        level: activeLow.price,
        pivotIndex: activeLow.index,
        index: i,
        originIndex: origin,
      })
      trend = 'bear'
      activeLow = null
    }
  }
  return { events, trend }
}
