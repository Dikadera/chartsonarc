import type { Breaker, Candle, Fvg, OrderBlock, StructureEvent, Sweep } from './types'

/**
 * Order blocks: the last opposing candle before the displacement that broke
 * structure. A bullish block is the last down candle before the impulse up.
 *
 * Status:
 *  - fresh: price has not returned to the block
 *  - tested: price traded into the block and it held (closes stayed beyond it)
 *  - broken: a candle closed through the block, which can turn it into a breaker
 */
export function findOrderBlocks(
  candles: Candle[],
  atr: number[],
  events: StructureEvent[],
  fvgs: Fvg[],
  maxLeg = 80,
): OrderBlock[] {
  const out: OrderBlock[] = []
  const seen = new Set<string>()

  for (const ev of events) {
    const o = ev.originIndex
    const b = ev.index
    if (b - o > maxLeg || b <= o) continue
    const bull = ev.dir === 'bull'

    // Displacement: first strong candle in the direction of the break after the origin.
    let d = b
    for (let k = o + 1; k <= b; k++) {
      const c = candles[k]
      const body = bull ? c.close - c.open : c.open - c.close
      if (body >= atr[k] * 0.9) {
        d = k
        break
      }
    }

    // Last opposing candle at or before the displacement, searching back to just before the origin.
    let obIdx = -1
    for (let k = d - 1; k >= Math.max(0, o - 3); k--) {
      const c = candles[k]
      if (bull ? c.close < c.open : c.close > c.open) {
        obIdx = k
        break
      }
    }
    if (obIdx < 0) continue

    const key = `${ev.dir}-${obIdx}`
    if (seen.has(key)) continue
    seen.add(key)

    const c = candles[obIdx]
    const top = c.high
    const bottom = c.low
    const withFvg = fvgs.some((f) => f.dir === ev.dir && f.index >= d - 1 && f.index <= d + 1)

    let status: OrderBlock['status'] = 'fresh'
    let testedIndex: number | undefined
    let brokenIndex: number | undefined
    for (let j = b + 1; j < candles.length; j++) {
      const cj = candles[j]
      if (bull ? cj.close < bottom : cj.close > top) {
        status = 'broken'
        brokenIndex = j
        break
      }
      if (status === 'fresh' && (bull ? cj.low <= top : cj.high >= bottom)) {
        status = 'tested'
        testedIndex = j
      }
    }

    out.push({
      dir: ev.dir,
      top,
      bottom,
      index: obIdx,
      breakIndex: b,
      status,
      testedIndex,
      brokenIndex,
      withFvg,
      fromChoch: ev.kind === 'CHoCH',
    })
  }
  return out
}

/**
 * Breaker blocks: an order block that failed. After price takes liquidity and
 * closes through the block, a structure shift confirms the failure and the
 * block flips polarity. A broken bullish block becomes a bearish breaker.
 */
export function findBreakers(
  candles: Candle[],
  orderBlocks: OrderBlock[],
  events: StructureEvent[],
  sweeps: Sweep[],
  confirmWindow = 15,
): Breaker[] {
  const out: Breaker[] = []
  for (const ob of orderBlocks) {
    if (ob.status !== 'broken' || ob.brokenIndex === undefined) continue
    const k = ob.brokenIndex
    const flipped = ob.dir === 'bull' ? 'bear' : 'bull'
    const shifted = events.some((e) => e.dir === flipped && e.index > ob.breakIndex && e.index >= k - 3 && e.index <= k + confirmWindow)
    if (!shifted) continue

    const sweptLiquidity = sweeps.some(
      (s) => s.index >= ob.breakIndex && s.index <= k && s.side === (ob.dir === 'bull' ? 'buyside' : 'sellside'),
    )

    let status: Breaker['status'] = 'waiting'
    let retestIndex: number | undefined
    for (let j = k + 1; j < candles.length; j++) {
      const c = candles[j]
      if (flipped === 'bear') {
        if (c.close > ob.top) {
          status = 'invalid'
          break
        }
        if (status === 'waiting' && c.high >= ob.bottom) {
          status = 'retested'
          retestIndex = j
        }
      } else {
        if (c.close < ob.bottom) {
          status = 'invalid'
          break
        }
        if (status === 'waiting' && c.low <= ob.top) {
          status = 'retested'
          retestIndex = j
        }
      }
    }
    out.push({
      dir: flipped,
      top: ob.top,
      bottom: ob.bottom,
      originIndex: ob.index,
      formedIndex: k,
      status,
      retestIndex,
      sweptLiquidity,
    })
  }
  return out
}
