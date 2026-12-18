import type { Candle, DealingRange, Inducement, OrderBlock, Pivot } from './types'

/**
 * Inducement (IDM): the minor pullback swing that sits between price and a point of interest.
 * Early traders put their stops behind it, and smart money usually takes it before the real
 * move from the order block.
 *
 * For a demand block the inducement is the nearest minor swing low above the block, formed
 * after the block and before price first returns to it. The unswept swing closest to the
 * block is the one still waiting to be taken. If every swing has been swept, the closest
 * swept one is reported as taken. Supply blocks mirror this with minor swing highs below.
 */
export function findInducements(
  candles: Candle[],
  minorPivots: Pivot[],
  orderBlocks: OrderBlock[],
  atr: number[],
  minorLen: number,
  limit = 5,
): Inducement[] {
  const out: Inducement[] = []
  const live = orderBlocks.filter((b) => b.status !== 'broken').slice(-limit)

  for (const ob of live) {
    const bull = ob.dir === 'bull'
    // Only the run-up to the first return to the block matters.
    const end = ob.testedIndex ?? candles.length
    const cands = minorPivots.filter(
      (p) =>
        p.kind === (bull ? 'low' : 'high') &&
        p.index > ob.index &&
        p.index + minorLen < end &&
        // Far enough from the block to be a real pullback, not the block's own noise.
        (bull ? p.price > ob.top + atr[p.index] * 0.25 : p.price < ob.bottom - atr[p.index] * 0.25),
    )
    if (cands.length === 0) continue

    const withTaken = cands.map((p) => {
      let takenIndex: number | undefined
      for (let j = p.index + minorLen + 1; j < end; j++) {
        if (bull ? candles[j].low < p.price : candles[j].high > p.price) {
          takenIndex = j
          break
        }
      }
      return { p, takenIndex }
    })

    // Nearest to the block: the lowest swing low above a demand block, the highest swing high below a supply block.
    const nearest = (list: typeof withTaken) => [...list].sort((x, y) => (bull ? x.p.price - y.p.price : y.p.price - x.p.price))[0]
    const unswept = withTaken.filter((c) => c.takenIndex === undefined)
    const chosen = unswept.length > 0 ? nearest(unswept) : nearest(withTaken)

    out.push({
      dir: ob.dir,
      level: chosen.p.price,
      index: chosen.p.index,
      taken: chosen.takenIndex !== undefined,
      takenIndex: chosen.takenIndex,
      poiIndex: ob.index,
    })
  }
  return out
}

/**
 * Current dealing range from the latest swing high and low. Above 50% is
 * premium (favour sells), below is discount (favour buys). Falls back to the
 * trailing extremes when price has already left the swing range.
 */
export function findDealingRange(candles: Candle[], swingPivots: Pivot[], fallbackBars = 80): DealingRange | null {
  if (candles.length < 10) return null
  const price = candles[candles.length - 1].close
  const lastHigh = [...swingPivots].reverse().find((p) => p.kind === 'high')
  const lastLow = [...swingPivots].reverse().find((p) => p.kind === 'low')

  let high: number
  let low: number
  let highIndex: number
  let lowIndex: number
  if (lastHigh && lastLow && lastHigh.price > lastLow.price && price <= lastHigh.price && price >= lastLow.price) {
    high = lastHigh.price
    low = lastLow.price
    highIndex = lastHigh.index
    lowIndex = lastLow.index
  } else {
    const from = Math.max(0, candles.length - fallbackBars)
    highIndex = from
    lowIndex = from
    for (let i = from; i < candles.length; i++) {
      if (candles[i].high > candles[highIndex].high) highIndex = i
      if (candles[i].low < candles[lowIndex].low) lowIndex = i
    }
    high = candles[highIndex].high
    low = candles[lowIndex].low
  }
  if (high <= low) return null

  const eq = (high + low) / 2
  const position = (price - low) / (high - low)
  const zone = position > 0.55 ? 'premium' : position < 0.45 ? 'discount' : 'equilibrium'
  return { high, low, eq, highIndex, lowIndex, zone, position }
}
