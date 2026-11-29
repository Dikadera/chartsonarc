import type { Candle, DealingRange, Inducement, Pivot, StructureEvent } from './types'

/**
 * Inducement (IDM): the first minor pullback swing inside a leg. Retail stops
 * pile up behind it, and smart money tends to take it before tapping the
 * order block that started the leg. Reported for the most recent legs.
 */
export function findInducements(
  candles: Candle[],
  minorPivots: Pivot[],
  events: StructureEvent[],
  minorLen: number,
  limit = 6,
): Inducement[] {
  const out: Inducement[] = []
  for (const ev of events.slice(-limit)) {
    const bull = ev.dir === 'bull'
    const kind = bull ? 'low' : 'high'
    const idm = minorPivots.find(
      (p) =>
        p.kind === kind &&
        p.index > ev.originIndex &&
        p.index + minorLen <= ev.index &&
        (bull ? p.price > candles[ev.originIndex].low : p.price < candles[ev.originIndex].high),
    )
    if (!idm) continue
    let takenIndex: number | undefined
    for (let j = ev.index + 1; j < candles.length; j++) {
      if (bull ? candles[j].low < idm.price : candles[j].high > idm.price) {
        takenIndex = j
        break
      }
    }
    out.push({ dir: ev.dir, level: idm.price, index: idm.index, taken: takenIndex !== undefined, takenIndex })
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
