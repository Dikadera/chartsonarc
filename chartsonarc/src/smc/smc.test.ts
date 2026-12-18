import { describe, expect, test } from 'bun:test'
import { findBreakers, findOrderBlocks } from './blocks'
import { findInducements } from './context'
import { findFvgs } from './imbalance'
import { atrSeries, findPivots } from './indicators'
import { findPools, findSweeps } from './liquidity'
import { analyzeStructure } from './structure'
import { analyze } from './index'
import type { Candle, OrderBlock, Pivot } from './types'

const SW = 4

/** Linear zig-zag through `points`, `steps` candles per leg, small wicks. */
function path(points: number[], steps = 8, wick = 0.2): Candle[] {
  const out: Candle[] = []
  let prev = points[0]
  let time = 1_700_000_000
  for (let s = 1; s < points.length; s++) {
    for (let k = 1; k <= steps; k++) {
      const close = points[s - 1] + ((points[s] - points[s - 1]) * k) / steps
      out.push({ time, open: prev, high: Math.max(prev, close) + wick, low: Math.min(prev, close) - wick, close, volume: 1 })
      prev = close
      time += 3600
    }
  }
  return out
}

const c = (o: number, h: number, l: number, cl: number, i = 0): Candle => ({ time: 1_700_000_000 + i * 3600, open: o, high: h, low: l, close: cl, volume: 1 })

describe('pivots', () => {
  test('finds swing highs and lows at the turning points', () => {
    const candles = path([100, 120, 105, 125])
    const pivots = findPivots(candles, SW)
    expect(pivots.map((p) => p.kind)).toEqual(['high', 'low'])
    expect(pivots[0].price).toBeCloseTo(120.2, 5)
    expect(pivots[1].price).toBeCloseTo(104.8, 5)
  })
})

describe('structure', () => {
  const candles = path([100, 120, 110, 130, 115, 100])
  const pivots = findPivots(candles, SW)
  const { events, trend } = analyzeStructure(candles, pivots, SW)

  test('first break is a BOS, the opposite break is a CHoCH', () => {
    expect(events.map((e) => `${e.kind}-${e.dir}`)).toEqual(['BOS-bull', 'CHoCH-bear'])
    expect(trend).toBe('bear')
  })

  test('breaks are decided by closes, not wicks', () => {
    const wickOnly = path([100, 120, 110])
    wickOnly.push(c(110, 125, 109, 118, wickOnly.length))
    const res = analyzeStructure(wickOnly, findPivots(wickOnly, SW), SW)
    expect(res.events).toHaveLength(0)
  })

  test('bull BOS records the leg origin at the pullback low', () => {
    const bos = events[0]
    expect(candles[bos.originIndex].low).toBeLessThan(110)
    expect(bos.originIndex).toBeGreaterThan(bos.pivotIndex)
  })
})

describe('fair value gaps', () => {
  test('detects a bullish gap and tracks partial then full fill', () => {
    const candles = [
      c(10, 11, 9.5, 10.5, 0),
      c(10.8, 13, 10.7, 12.8, 1),
      c(12.8, 14, 12.5, 13.5, 2),
      c(13.5, 14, 12.0, 13.0, 3),
      c(13, 13.2, 10.5, 11, 4),
    ]
    const atr = candles.map(() => 1)
    const fvgs = findFvgs(candles, atr)
    expect(fvgs).toHaveLength(1)
    expect(fvgs[0]).toMatchObject({ dir: 'bull', bottom: 11, top: 12.5, status: 'filled', filledIndex: 4 })
    const partial = findFvgs(candles.slice(0, 4), atr)
    expect(partial[0].status).toBe('partial')
  })

  test('detects a bearish gap', () => {
    const candles = [c(20, 20.5, 19, 19.2, 0), c(19.1, 19.2, 16.5, 16.8, 1), c(16.8, 17.5, 15.5, 16, 2)]
    const fvgs = findFvgs(candles, [1, 1, 1])
    expect(fvgs[0]).toMatchObject({ dir: 'bear', top: 19, bottom: 17.5, status: 'open' })
  })

  test('ignores gaps smaller than the ATR filter', () => {
    const candles = [c(10, 11, 9.5, 10.5, 0), c(10.8, 12, 10.7, 11.9, 1), c(11.9, 13, 11.05, 12.5, 2)]
    expect(findFvgs(candles, [10, 10, 10])).toHaveLength(0)
  })
})

describe('liquidity', () => {
  test('wick through a swing high that closes back is a buyside sweep', () => {
    const candles = path([100, 120, 105, 112])
    candles.push(c(112, 121, 111, 119.5, candles.length))
    const sweeps = findSweeps(candles, findPivots(candles, SW), [], SW, 0.1)
    expect(sweeps.some((s) => s.side === 'buyside' && Math.abs(s.level - 120.2) < 0.01 && s.index === candles.length - 1)).toBe(true)
  })

  test('a close beyond the level is a break, not a sweep', () => {
    const candles = path([100, 120, 105, 112])
    candles.push(c(112, 123, 111, 122, candles.length))
    const sweeps = findSweeps(candles, findPivots(candles, SW), [], SW, 0.1)
    expect(sweeps.some((s) => s.side === 'buyside')).toBe(false)
  })

  test('groups equal highs into a pool', () => {
    const candles = path([100, 120, 108, 120.1, 105, 110])
    const pivots = findPivots(candles, SW)
    const pools = findPools(candles, pivots, SW, 0.5)
    expect(pools).toHaveLength(1)
    expect(pools[0]).toMatchObject({ kind: 'EQH', swept: false })
    expect(pools[0].indices).toHaveLength(2)
  })
})

describe('order and breaker blocks', () => {
  test('bullish BOS yields a demand block on the last down candle before displacement', () => {
    const candles = path([100, 120, 110, 130, 115, 100])
    const atr = atrSeries(candles)
    const pivots = findPivots(candles, SW)
    const { events } = analyzeStructure(candles, pivots, SW)
    const fvgs = findFvgs(candles, atr)
    const blocks = findOrderBlocks(candles, atr, events, fvgs)
    const bull = blocks.find((b) => b.dir === 'bull')
    expect(bull).toBeDefined()
    expect(candles[bull!.index].close).toBeLessThan(candles[bull!.index].open)
    expect(bull!.index).toBe(events[0].originIndex)
  })

  test('a broken demand block that is followed by a bearish shift becomes a bearish breaker', () => {
    const candles = path([100, 120, 110, 130, 115, 100])
    const atr = atrSeries(candles)
    const { events } = analyzeStructure(candles, findPivots(candles, SW), SW)
    const blocks = findOrderBlocks(candles, atr, events, findFvgs(candles, atr))
    const breakers = findBreakers(candles, blocks, events, [])
    expect(breakers.length).toBeGreaterThan(0)
    expect(breakers.every((b) => b.dir === 'bear')).toBe(true)
  })
})

describe('structure rules', () => {
  const kinds = (pts: number[]) => {
    const candles = path(pts)
    return analyzeStructure(candles, findPivots(candles, SW), SW).events
  }

  test('a lower pullback high inside the retracement is not a BOS', () => {
    // BOS at 130, then a lower high at 126, then a close above 126 that never reaches 130.
    const events = kinds([100, 120, 110, 130, 118, 126, 119, 128])
    expect(events.map((e) => `${e.kind}-${e.dir}`)).toEqual(['BOS-bull'])
  })

  test('closing through the structural high again is another BOS', () => {
    const events = kinds([100, 120, 110, 130, 118, 126, 119, 135])
    expect(events.map((e) => `${e.kind}-${e.dir}`)).toEqual(['BOS-bull', 'BOS-bull'])
    expect(events[1].level).toBeCloseTo(130.2, 5)
  })

  test('breaking a pullback low that is not protected yet is not a CHoCH', () => {
    // After the BOS the protected low is the 110 base. Closing under the 118 pullback low is internal.
    const events = kinds([100, 120, 110, 130, 118, 126, 114])
    expect(events.map((e) => `${e.kind}-${e.dir}`)).toEqual(['BOS-bull'])
  })

  test('a close under the protected low is the CHoCH', () => {
    const events = kinds([100, 120, 110, 130, 118, 126, 114, 105])
    expect(events.map((e) => `${e.kind}-${e.dir}`)).toEqual(['BOS-bull', 'CHoCH-bear'])
    expect(events[1].level).toBeCloseTo(109.8, 1)
  })

  test('a bearish trend flips with a CHoCH above the protected high', () => {
    const events = kinds([130, 110, 120, 100, 112, 104, 116, 126])
    const last = events[events.length - 1]
    expect(`${last.kind}-${last.dir}`).toBe('CHoCH-bull')
  })
})

describe('inducement', () => {
  const flat = () => Array.from({ length: 40 }, (_, i) => c(100, 101, 99, 100, i))
  const atr = Array.from({ length: 40 }, () => 2)
  const block: OrderBlock = { dir: 'bull', top: 90, bottom: 88, index: 5, breakIndex: 8, status: 'fresh', withFvg: false, fromChoch: false }
  const low = (index: number, price: number): Pivot => ({ index, time: index, price, kind: 'low' })

  test('picks the minor low closest to the block that is still unswept', () => {
    const [idm] = findInducements(flat(), [low(10, 95), low(20, 92)], [block], atr, 3)
    expect(idm).toMatchObject({ dir: 'bull', level: 92, index: 20, taken: false, poiIndex: 5 })
  })

  test('reports it as taken once price swept it before reaching the block', () => {
    const candles = flat()
    candles[30] = c(100, 101, 91, 100, 30)
    const [idm] = findInducements(candles, [low(10, 95), low(20, 92)], [block], atr, 3)
    expect(idm).toMatchObject({ level: 92, taken: true, takenIndex: 30 })
  })

  test('ignores swings hugging the block and swings formed after the first tap', () => {
    const tested: OrderBlock = { ...block, status: 'tested', testedIndex: 25 }
    expect(findInducements(flat(), [low(10, 90.3), low(24, 93)], [tested], atr, 3)).toEqual([])
  })

  test('supply blocks use minor highs below the block', () => {
    const supply: OrderBlock = { ...block, dir: 'bear', top: 112, bottom: 110 }
    const high = (index: number, price: number): Pivot => ({ index, time: index, price, kind: 'high' })
    const [idm] = findInducements(flat(), [high(10, 105), high(20, 108)], [supply], atr, 3)
    expect(idm).toMatchObject({ dir: 'bear', level: 108, taken: false })
  })
})

describe('analyze', () => {
  test('returns a stable, internally consistent result', () => {
    const candles = path([100, 120, 110, 130, 115, 128, 118, 135, 122, 126])
    const a = analyze(candles)
    expect(a.trend).toBe('bull')
    expect(a.range).not.toBeNull()
    for (const s of a.setups) {
      expect(s.dir).toBe('bull')
      expect(s.stop).toBeLessThan(s.entry)
      expect(s.entry - s.stop).toBeGreaterThanOrEqual(a.atr * 0.99)
      expect(s.tp1).toBeGreaterThan(s.entry)
      expect(s.rr1).toBeGreaterThanOrEqual(1.5)
    }
    expect(a.narrative.length).toBeGreaterThan(0)
  })

  test('handles tiny inputs without throwing', () => {
    expect(analyze([]).trend).toBeNull()
    expect(analyze(path([1, 2], 5)).setups).toEqual([])
  })
})
