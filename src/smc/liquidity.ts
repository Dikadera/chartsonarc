import type { Candle, LiquidityPool, Pivot, Sweep } from './types'

/**
 * Equal highs / equal lows: two or more swing pivots of the same kind within
 * `tol` of each other with no meaningfully higher (lower) price between them.
 * Resting stop orders cluster there, which makes them liquidity pools.
 */
export function findPools(
  candles: Candle[],
  pivots: Pivot[],
  len: number,
  tol: number,
  maxGap = 120,
): LiquidityPool[] {
  const pools: LiquidityPool[] = []
  for (const kind of ['high', 'low'] as const) {
    const list = pivots.filter((p) => p.kind === kind)
    const used = new Set<number>()
    for (let a = 0; a < list.length; a++) {
      if (used.has(list[a].index)) continue
      const members = [list[a]]
      for (let b = a + 1; b < list.length; b++) {
        const first = members[0]
        const next = list[b]
        if (next.index - first.index > maxGap) break
        if (Math.abs(next.price - first.price) > tol) continue
        // Reject when price travelled well beyond the level between the two pivots.
        let clean = true
        const last = members[members.length - 1]
        for (let k = last.index + 1; k < next.index; k++) {
          if (kind === 'high' ? candles[k].high > Math.max(last.price, next.price) + tol : candles[k].low < Math.min(last.price, next.price) - tol) {
            clean = false
            break
          }
        }
        if (clean) members.push(next)
      }
      if (members.length >= 2) {
        members.forEach((m) => used.add(m.index))
        const level = kind === 'high' ? Math.max(...members.map((m) => m.price)) : Math.min(...members.map((m) => m.price))
        pools.push({
          kind: kind === 'high' ? 'EQH' : 'EQL',
          level,
          indices: members.map((m) => m.index),
          validFrom: members[members.length - 1].index + len,
          swept: false,
        })
      }
    }
  }

  // Resolve whether each pool has since been swept or run through.
  for (const pool of pools) {
    for (let j = pool.validFrom + 1; j < candles.length; j++) {
      const c = candles[j]
      const taken = pool.kind === 'EQH' ? c.high > pool.level : c.low < pool.level
      if (taken) {
        pool.swept = true
        pool.sweptIndex = j
        break
      }
    }
  }
  return pools.sort((a, b) => a.validFrom - b.validFrom)
}

/**
 * Liquidity sweeps: a candle pokes through a resting level with its wick but
 * closes back on the original side. A close beyond the level is a break, not a
 * sweep, and consumes the level.
 */
export function findSweeps(
  candles: Candle[],
  pivots: Pivot[],
  pools: LiquidityPool[],
  len: number,
  minPoke: number,
): Sweep[] {
  type Level = { price: number; side: 'buyside' | 'sellside'; source: 'swing' | 'equal'; levelIndex: number; from: number }
  const levels: Level[] = []
  for (const p of pivots) {
    levels.push({
      price: p.price,
      side: p.kind === 'high' ? 'buyside' : 'sellside',
      source: 'swing',
      levelIndex: p.index,
      from: p.index + len + 1,
    })
  }
  for (const pool of pools) {
    levels.push({
      price: pool.level,
      side: pool.kind === 'EQH' ? 'buyside' : 'sellside',
      source: 'equal',
      levelIndex: pool.indices[pool.indices.length - 1],
      from: pool.validFrom + 1,
    })
  }

  const sweeps: Sweep[] = []
  for (const lv of levels) {
    for (let j = lv.from; j < candles.length; j++) {
      const c = candles[j]
      if (lv.side === 'buyside') {
        if (c.high > lv.price) {
          if (c.close < lv.price && c.high - lv.price >= minPoke) {
            sweeps.push({ side: 'buyside', level: lv.price, source: lv.source, levelIndex: lv.levelIndex, index: j, extreme: c.high })
          }
          break
        }
      } else if (c.low < lv.price) {
        if (c.close > lv.price && lv.price - c.low >= minPoke) {
          sweeps.push({ side: 'sellside', level: lv.price, source: lv.source, levelIndex: lv.levelIndex, index: j, extreme: c.low })
        }
        break
      }
    }
  }

  // Equal-level sweeps and swing sweeps often describe the same candle; keep the stronger (equal) one.
  const keyed = new Map<string, Sweep>()
  for (const s of sweeps) {
    const key = `${s.side}-${s.index}`
    const existing = keyed.get(key)
    if (!existing || (s.source === 'equal' && existing.source === 'swing')) keyed.set(key, s)
  }
  return [...keyed.values()].sort((a, b) => a.index - b.index)
}
