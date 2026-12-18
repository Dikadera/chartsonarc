import type { Candle } from '@/smc'

/**
 * Roll finer candles up into `bucketSeconds` candles aligned to UTC.
 * The oldest bucket is dropped when it starts mid-bucket, so every bar is complete at its open.
 */
export function aggregate(candles: Candle[], bucketSeconds: number): Candle[] {
  const sorted = [...candles].sort((a, b) => a.time - b.time)
  const out: Candle[] = []
  let current: Candle | null = null
  let firstAligned = true
  for (const c of sorted) {
    const key = Math.floor(c.time / bucketSeconds) * bucketSeconds
    if (current && current.time === key) {
      current.high = Math.max(current.high, c.high)
      current.low = Math.min(current.low, c.low)
      current.close = c.close
      current.volume += c.volume
    } else {
      current = { time: key, open: c.open, high: c.high, low: c.low, close: c.close, volume: c.volume }
      if (out.length === 0) firstAligned = c.time === key
      out.push(current)
    }
  }
  if (!firstAligned) out.shift()
  return out
}
