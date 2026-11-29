import { expect, test } from 'bun:test'
import { aggregate } from './aggregate'

const H = 3600
const base = 1_700_000_000 - (1_700_000_000 % (4 * H))
const bar = (i: number, o: number, h: number, l: number, c: number) => ({ time: base + i * H, open: o, high: h, low: l, close: c, volume: 1 })

test('rolls four hourly candles into one 4H candle', () => {
  const out = aggregate([bar(0, 10, 12, 9, 11), bar(1, 11, 15, 10, 14), bar(2, 14, 14.5, 8, 9), bar(3, 9, 13, 8.5, 12)], 4 * H)
  expect(out).toHaveLength(1)
  expect(out[0]).toEqual({ time: base, open: 10, high: 15, low: 8, close: 12, volume: 4 })
})

test('drops a leading bucket that starts mid-bucket and keeps the live partial bucket', () => {
  const out = aggregate([bar(2, 1, 2, 1, 2), bar(3, 2, 3, 2, 3), bar(4, 3, 4, 3, 4), bar(5, 4, 5, 4, 5)], 4 * H)
  expect(out).toHaveLength(1)
  expect(out[0].time).toBe(base + 4 * H)
  expect(out[0].close).toBe(5)
})
