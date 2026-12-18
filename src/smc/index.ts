import { fmtPrice } from '@/lib/format'
import { findBreakers, findOrderBlocks } from './blocks'
import { findDealingRange, findInducements } from './context'
import { findFvgs } from './imbalance'
import { atrSeries, findPivots, labelPivots } from './indicators'
import { findPools, findSweeps } from './liquidity'
import { buildSetups } from './setups'
import { analyzeStructure } from './structure'
import type { Candle, SmcAnalysis } from './types'

export * from './types'

export const SWING_LEN = 4
export const MINOR_LEN = 3

export function analyze(candles: Candle[]): SmcAnalysis {
  const n = candles.length
  if (n < 30) {
    return {
      candles,
      atr: 0,
      price: n ? candles[n - 1].close : 0,
      trend: null,
      pivots: [],
      events: [],
      pools: [],
      sweeps: [],
      fvgs: [],
      orderBlocks: [],
      breakers: [],
      inducements: [],
      range: null,
      setups: [],
      narrative: ['Not enough candles to read structure yet.'],
    }
  }

  const atr = atrSeries(candles)
  const atrNow = atr[n - 1]
  const price = candles[n - 1].close

  const rawPivots = findPivots(candles, SWING_LEN)
  const pivots = labelPivots(rawPivots, atrNow * 0.1)
  const minorPivots = findPivots(candles, MINOR_LEN)

  const { events, trend } = analyzeStructure(candles, rawPivots, SWING_LEN)
  const pools = findPools(candles, rawPivots, SWING_LEN, atrNow * 0.12)
  const sweeps = findSweeps(candles, rawPivots, pools, SWING_LEN, atrNow * 0.03)
  const fvgs = findFvgs(candles, atr)
  const orderBlocks = findOrderBlocks(candles, atr, events, fvgs)
  const breakers = findBreakers(candles, orderBlocks, events, sweeps)
  const inducements = findInducements(candles, minorPivots, orderBlocks, atr, MINOR_LEN)
  const range = findDealingRange(candles, rawPivots)
  const setups = buildSetups({ candles, atr: atrNow, trend, pivots: rawPivots, pools, sweeps, fvgs, orderBlocks, breakers, inducements, range })

  const narrative: string[] = []
  const last = events[events.length - 1]
  if (last) {
    const ago = n - 1 - last.index
    narrative.push(
      `Structure is ${last.dir === 'bull' ? 'bullish' : 'bearish'}. The last shift was a ${last.kind} ${last.dir === 'bull' ? 'above' : 'below'} ${fmtPrice(last.level)}, ${ago === 0 ? 'on the latest candle' : `${ago} candles ago`}.`,
    )
  } else {
    narrative.push('No confirmed break of structure in this window yet.')
  }
  if (range) {
    const pct = Math.round(range.position * 100)
    narrative.push(
      range.zone === 'equilibrium'
        ? `Price is near equilibrium (${pct}% of the range). Wait for a reaction at the extremes.`
        : `Price is in ${range.zone} (${pct}% of the range ${fmtPrice(range.low)} to ${fmtPrice(range.high)}), which favours ${range.zone === 'discount' ? 'buys' : 'sells'}.`,
    )
  }
  const lastSweep = sweeps[sweeps.length - 1]
  if (lastSweep && n - 1 - lastSweep.index <= 40) {
    narrative.push(
      `${lastSweep.side === 'sellside' ? 'Sellside' : 'Buyside'} liquidity at ${fmtPrice(lastSweep.level)} was swept ${n - 1 - lastSweep.index} candles ago.`,
    )
  }
  const idm = setups[0] ? inducements.find((i) => i.poiIndex === setups[0].zoneIndex && i.dir === setups[0].dir) : undefined
  if (idm) {
    narrative.push(
      idm.taken
        ? `Inducement at ${fmtPrice(idm.level)} was already taken, so the order block is cleared for a reaction.`
        : `Inducement at ${fmtPrice(idm.level)} is still resting. Price often takes it before reacting from the order block.`,
    )
  }
  if (setups[0]) {
    const s = setups[0]
    narrative.push(
      `Best ${s.dir === 'bull' ? 'long' : 'short'} idea: ${s.source.toLowerCase()} at ${fmtPrice(s.zoneBottom)} to ${fmtPrice(s.zoneTop)} (grade ${s.grade}, ${s.rr1.toFixed(1)}R to first target).`,
    )
  }

  return { candles, atr: atrNow, price, trend, pivots, events, pools, sweeps, fvgs, orderBlocks, breakers, inducements, range, setups, narrative }
}
