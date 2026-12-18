import type {
  Breaker,
  Candle,
  DealingRange,
  Dir,
  Fvg,
  Inducement,
  LiquidityPool,
  OrderBlock,
  Pivot,
  Setup,
  SetupSource,
  Sweep,
} from './types'

interface Inputs {
  candles: Candle[]
  atr: number
  trend: Dir | null
  pivots: Pivot[]
  pools: LiquidityPool[]
  sweeps: Sweep[]
  fvgs: Fvg[]
  orderBlocks: OrderBlock[]
  breakers: Breaker[]
  inducements: Inducement[]
  range: DealingRange | null
}

interface Candidate {
  source: SetupSource
  top: number
  bottom: number
  index: number
  stopAnchor: number
  reasons: string[]
  score: number
}

interface Target {
  price: number
  label: string
}

const overlaps = (aTop: number, aBottom: number, bTop: number, bBottom: number) => Math.min(aTop, bTop) > Math.max(aBottom, bBottom)

/** Unswept liquidity beyond `entry` in the trade direction, nearest first. */
function liquidityTargets(dir: Dir, entry: number, inp: Inputs): Target[] {
  const { candles, pivots, pools, range } = inp
  const targets: Target[] = []
  const bull = dir === 'bull'
  for (const p of pivots) {
    if (bull ? p.kind !== 'high' || p.price <= entry : p.kind !== 'low' || p.price >= entry) continue
    let taken = false
    for (let j = p.index + 1; j < candles.length; j++) {
      if (bull ? candles[j].high > p.price : candles[j].low < p.price) {
        taken = true
        break
      }
    }
    if (!taken) targets.push({ price: p.price, label: bull ? 'Buyside liquidity' : 'Sellside liquidity' })
  }
  for (const pool of pools) {
    if (pool.swept) continue
    if (bull ? pool.kind === 'EQH' && pool.level > entry : pool.kind === 'EQL' && pool.level < entry) {
      targets.push({ price: pool.level, label: bull ? 'Equal highs' : 'Equal lows' })
    }
  }
  if (range) {
    const extreme = bull ? range.high : range.low
    if (bull ? extreme > entry : extreme < entry) targets.push({ price: extreme, label: bull ? 'Range high' : 'Range low' })
  }
  return targets.sort((a, b) => (bull ? a.price - b.price : b.price - a.price))
}

export function buildSetups(inp: Inputs): Setup[] {
  const { candles, atr, trend, fvgs, orderBlocks, breakers, sweeps, inducements, range } = inp
  if (!trend || candles.length < 20 || atr <= 0) return []
  const n = candles.length
  const price = candles[n - 1].close
  const bull = trend === 'bull'
  const candidates: Candidate[] = []

  for (const ob of orderBlocks) {
    if (ob.dir !== trend || ob.status === 'broken' || n - 1 - ob.index > 300) continue
    const reasons = [`${bull ? 'Demand' : 'Supply'} order block that ${ob.fromChoch ? 'caused a change of character' : 'broke structure'}`]
    let score = 2
    if (ob.fromChoch) {
      score += 1
      reasons.push('Formed on a CHoCH, the first sign of a trend flip')
    }
    if (ob.withFvg) {
      score += 1
      reasons.push('Left a fair value gap in the displacement')
    }
    if (ob.status === 'fresh') {
      score += 1
      reasons.push('Fresh: price has not revisited it')
    } else reasons.push('Already tested once and held')
    candidates.push({ source: 'Order block', top: ob.top, bottom: ob.bottom, index: ob.index, stopAnchor: bull ? ob.bottom : ob.top, reasons, score })
  }

  for (const br of breakers) {
    if (br.dir !== trend || br.status === 'invalid' || n - 1 - br.formedIndex > 250) continue
    const reasons = [`${bull ? 'Bullish' : 'Bearish'} breaker: a failed ${bull ? 'supply' : 'demand'} block that flipped polarity`]
    let score = 2
    if (br.sweptLiquidity) {
      score += 1
      reasons.push('Liquidity was grabbed before the block failed')
    }
    if (br.status === 'waiting') {
      score += 1
      reasons.push('Fresh: not retested yet')
    }
    candidates.push({ source: 'Breaker block', top: br.top, bottom: br.bottom, index: br.formedIndex, stopAnchor: bull ? br.bottom : br.top, reasons, score })
  }

  for (const f of fvgs) {
    if (f.dir !== trend || f.status === 'filled' || n - 1 - f.index > 120) continue
    const mid = candles[f.index]
    candidates.push({
      source: 'Fair value gap',
      top: f.top,
      bottom: f.bottom,
      index: f.index,
      stopAnchor: bull ? mid.low : mid.high,
     
      reasons: [`${bull ? 'Bullish' : 'Bearish'} imbalance left by displacement`],
      score: 1,
    })
  }

  const setups: Setup[] = []
  for (const c of candidates) {
    // Zone must still be on the correct side of price.
    if (bull ? price < c.bottom : price > c.top) continue
    // FVGs that overlap a stronger block are already counted as confluence there.
    if (c.source === 'Fair value gap' && candidates.some((o) => o.source !== 'Fair value gap' && overlaps(c.top, c.bottom, o.top, o.bottom))) continue
    if (c.source !== 'Fair value gap' && !c.reasons.some((r) => r.includes('fair value gap'))) {
      const overlapping = fvgs.find((f) => f.dir === trend && f.status !== 'filled' && overlaps(c.top, c.bottom, f.top, f.bottom))
      if (overlapping) {
        c.score += 1
        c.reasons.push('Overlaps an open fair value gap')
      }
    }

    const mid = (c.top + c.bottom) / 2
    if (range) {
      const inDiscount = mid < range.eq
      if (bull === inDiscount) {
        c.score += 2
        c.reasons.push(bull ? 'Sits in discount, below the range midpoint' : 'Sits in premium, above the range midpoint')
      } else {
        c.score -= 2
        c.reasons.push(bull ? 'Sits in premium: buying expensive' : 'Sits in discount: selling cheap')
      }
    }

    const sweep = [...sweeps].reverse().find((s) => s.side === (bull ? 'sellside' : 'buyside') && s.index >= c.index - 12)
    if (sweep) {
      c.score += 2
      c.reasons.push(`${bull ? 'Sellside' : 'Buyside'} liquidity swept at ${sweep.level.toFixed(sweep.level >= 100 ? 2 : 4)}`)
    }

    // Inducement is tied to the order block it protects.
    const idm = c.source === 'Order block' ? inducements.find((i) => i.poiIndex === c.index && i.dir === trend) : undefined
    if (idm?.taken) {
      c.score += 1
      c.reasons.push(`Inducement at ${idm.level.toFixed(idm.level >= 100 ? 2 : 4)} was taken before the block`)
    } else if (idm) {
      c.reasons.push(`Inducement at ${idm.level.toFixed(idm.level >= 100 ? 2 : 4)} is still resting: wait for it to be taken first`)
    }

    if (c.score < 3) continue

    const entry = mid
    // Invalidation sits beyond the whole zone, and beyond the liquidity sweep wick when one sits right behind it,
    // because that wick is where the move started. A buffer keeps ordinary noise and stop hunts from tagging it.
    let anchor = c.stopAnchor
    if (sweep && Math.abs(sweep.extreme - anchor) <= atr * 3) anchor = bull ? Math.min(anchor, sweep.extreme) : Math.max(anchor, sweep.extreme)
    const buffer = Math.max(atr * 0.35, (c.top - c.bottom) * 0.15)
    // Never closer than 1.25 ATR to entry, so a thin block cannot produce a stop that normal candles reach.
    const risk = Math.max(Math.abs(entry - anchor) + buffer, atr * 1.25)
    const stop = bull ? entry - risk : entry + risk

    const targets = liquidityTargets(trend, entry, inp)
    const rOf = (p: number) => Math.abs(p - entry) / risk
    const t1 = targets.find((t) => rOf(t.price) >= 1.5)
    const tp1 = t1 ?? { price: bull ? entry + risk * 2 : entry - risk * 2, label: '2R projection' }
    const t2 = targets.find((t) => rOf(t.price) >= rOf(tp1.price) + 0.5)
    const tp2 = t2 ?? { price: bull ? entry + risk * 3.5 : entry - risk * 3.5, label: '3.5R projection' }

    const distance = price > c.top ? price - c.top : price < c.bottom ? c.bottom - price : 0
    const distanceAtr = distance / atr
    if (distanceAtr > 12) continue
    const state: Setup['state'] = distance === 0 ? 'in-zone' : distanceAtr <= 3 ? 'approaching' : 'pending'
    const score = Math.max(0, Math.min(10, c.score))
    if (rOf(tp1.price) > 12) continue

    setups.push({
      id: `${c.source}-${trend}-${c.index}`,
      dir: trend,
      source: c.source,
      zoneTop: c.top,
      zoneBottom: c.bottom,
      zoneIndex: c.index,
      entry,
      stop,
      tp1: tp1.price,
      tp2: tp2.price,
      tp1Label: tp1.label,
      tp2Label: tp2.label,
      rr1: rOf(tp1.price),
      rr2: rOf(tp2.price),
      score,
      grade: score >= 7 ? 'A' : score >= 5 ? 'B' : 'C',
      state,
      distanceAtr,
      reasons: c.reasons,
    })
  }

  // Keep the strongest idea where zones overlap, so the list shows distinct areas of the chart.
  const ranked = setups.sort((a, b) => b.score - a.score || a.distanceAtr - b.distanceAtr)
  const distinct: Setup[] = []
  for (const s of ranked) {
    if (!distinct.some((d) => overlaps(s.zoneTop, s.zoneBottom, d.zoneTop, d.zoneBottom))) distinct.push(s)
  }
  return distinct.slice(0, 4)
}
