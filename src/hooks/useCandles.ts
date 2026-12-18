import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { aggregate } from '@/lib/aggregate'
import type { Candle } from '@/smc'

export const PRODUCTS = [
  { id: 'BTC-USD', label: 'BTC', name: 'Bitcoin' },
  { id: 'ETH-USD', label: 'ETH', name: 'Ethereum' },
  { id: 'SOL-USD', label: 'SOL', name: 'Solana' },
  { id: 'XRP-USD', label: 'XRP', name: 'XRP' },
  { id: 'LINK-USD', label: 'LINK', name: 'Chainlink' },
  { id: 'PAXG-USD', label: 'GOLD', name: 'Gold (PAXG, 1 token = 1 oz)' },
  { id: 'HYPE-USD', label: 'HYPE', name: 'Hyperliquid' },
  { id: 'QNT-USD', label: 'QNT', name: 'Quant' },
  { id: 'ZEC-USD', label: 'ZEC', name: 'Zcash' },
  { id: 'NEAR-USD', label: 'NEAR', name: 'NEAR Protocol' },
] as const

export const TIMEFRAMES = [
  { label: '5m', granularity: 300 },
  { label: '15m', granularity: 900 },
  { label: '1H', granularity: 3600 },
  { label: '4H', granularity: 14400 },
  { label: '6H', granularity: 21600 },
  { label: '1D', granularity: 86400 },
] as const

type Provider = 'binance' | 'coinbase' | 'kraken'

export const PROVIDER_NAME: Record<Provider, string> = { binance: 'Binance', coinbase: 'Coinbase Exchange', kraken: 'Kraken' }

/** The public market-data mirror has open CORS and no regional block; the main host is the backup. */
const BINANCE_HOSTS = ['https://data-api.binance.vision', 'https://api.binance.com']
const BINANCE_INTERVAL: Record<number, string> = { 300: '5m', 900: '15m', 3600: '1h', 14400: '4h', 21600: '6h', 86400: '1d' }
const COINBASE = 'https://api.exchange.coinbase.com'
const KRAKEN = 'https://api.kraken.com/0/public/OHLC'
const POLL_MS = 10_000
const REQUEST_TIMEOUT_MS = 10_000

interface Plan {
  /** Candle size to request from the provider, in seconds */
  source: number
  /** Roll the fetched candles up to this size, or null when the provider has it natively */
  aggregateTo: number | null
  pages: number
}

/** Coinbase has no 4H, Kraken has no 6H: build them from hourly candles. */
function planFor(provider: Provider, granularity: number): Plan {
  if (provider === 'binance') return { source: granularity, aggregateTo: null, pages: 1 }
  if (provider === 'coinbase') {
    return granularity === 14400 ? { source: 3600, aggregateTo: granularity, pages: 5 } : { source: granularity, aggregateTo: null, pages: 2 }
  }
  return [300, 900, 3600, 14400, 86400].includes(granularity)
    ? { source: granularity, aggregateTo: null, pages: 1 }
    : { source: 3600, aggregateTo: granularity, pages: 1 }
}

/** fetch with a hard timeout so a stalled mobile connection fails instead of hanging. */
async function getJson(url: string, parent: AbortSignal): Promise<unknown> {
  const controller = new AbortController()
  const onAbort = () => controller.abort()
  parent.addEventListener('abort', onAbort)
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS)
  try {
    const res = await fetch(url, { signal: controller.signal })
    if (!res.ok) throw new Error(`Market data request failed (${res.status})`)
    return await res.json()
  } catch (e) {
    if (parent.aborted) throw e
    if (controller.signal.aborted) throw new Error('Market data request timed out')
    throw e
  } finally {
    clearTimeout(timer)
    parent.removeEventListener('abort', onAbort)
  }
}

type CoinbaseRow = [number, number, number, number, number, number]

async function coinbasePage(product: string, source: number, end: number | null, signal: AbortSignal): Promise<Candle[]> {
  let url = `${COINBASE}/products/${product}/candles?granularity=${source}`
  if (end !== null) {
    const start = end - source * 300
    url += `&start=${new Date(start * 1000).toISOString()}&end=${new Date(end * 1000).toISOString()}`
  }
  const rows = (await getJson(url, signal)) as CoinbaseRow[]
  if (!Array.isArray(rows)) throw new Error('Unexpected market data response')
  return rows.map(([time, low, high, open, close, volume]) => ({ time, open, high, low, close, volume }))
}

async function binanceCandles(product: string, source: number, limit: number, signal: AbortSignal): Promise<Candle[]> {
  const symbol = `${product.replace('-USD', '')}USDT`
  const interval = BINANCE_INTERVAL[source]
  if (!interval) throw new Error('Unsupported timeframe')
  let lastError: unknown = null
  for (const host of BINANCE_HOSTS) {
    try {
      const rows = (await getJson(`${host}/api/v3/klines?symbol=${symbol}&interval=${interval}&limit=${limit}`, signal)) as (string | number)[][]
      if (!Array.isArray(rows)) throw new Error('Unexpected market data response')
      return rows.map((r) => ({ time: Math.floor(Number(r[0]) / 1000), open: Number(r[1]), high: Number(r[2]), low: Number(r[3]), close: Number(r[4]), volume: Number(r[5]) }))
    } catch (e) {
      if (signal.aborted) throw e
      lastError = e
    }
  }
  throw lastError
}

async function krakenCandles(product: string, source: number, signal: AbortSignal): Promise<Candle[]> {
  const base = product.replace('-USD', '')
  const pair = `${base === 'BTC' ? 'XBT' : base}USD`
  const data = (await getJson(`${KRAKEN}?pair=${pair}&interval=${source / 60}`, signal)) as {
    error?: string[]
    result?: Record<string, unknown>
  }
  if (data.error?.length) throw new Error(data.error[0])
  const key = Object.keys(data.result ?? {}).find((k) => k !== 'last')
  const rows = key ? (data.result?.[key] as (string | number)[][]) : null
  if (!rows) throw new Error('Unexpected market data response')
  return rows.map((r) => ({ time: Number(r[0]), open: Number(r[1]), high: Number(r[2]), low: Number(r[3]), close: Number(r[4]), volume: Number(r[6]) }))
}

async function fetchHistory(provider: Provider, product: string, plan: Plan, signal: AbortSignal): Promise<Candle[]> {
  if (provider === 'binance') return merge([], await binanceCandles(product, plan.source, 500, signal))
  if (provider === 'kraken') return merge([], await krakenCandles(product, plan.source, signal))
  let all = await coinbasePage(product, plan.source, null, signal)
  for (let p = 1; p < plan.pages && all.length > 0; p++) {
    const oldest = Math.min(...all.map((c) => c.time))
    const older = await coinbasePage(product, plan.source, oldest, signal)
    if (older.length === 0) break
    all = merge(all, older)
  }
  return merge([], all)
}

async function fetchLatest(provider: Provider, product: string, plan: Plan, signal: AbortSignal): Promise<Candle[]> {
  if (provider === 'binance') return binanceCandles(product, plan.source, 10, signal)
  return provider === 'kraken' ? krakenCandles(product, plan.source, signal) : coinbasePage(product, plan.source, null, signal)
}

function merge(existing: Candle[], incoming: Candle[]): Candle[] {
  const map = new Map<number, Candle>()
  for (const c of existing) map.set(c.time, c)
  for (const c of incoming) map.set(c.time, c)
  return [...map.values()].sort((a, b) => a.time - b.time)
}

export interface CandleFeed {
  candles: Candle[]
  status: 'loading' | 'ready' | 'error'
  error: string | null
  /** Unix ms of the last successful refresh */
  updatedAt: number | null
  /** Where the candles came from */
  source: string
  refresh: () => void
}

/** Public candles. Binance first, then Coinbase, then Kraken if the earlier ones are unreachable or rate-limited. */
export function useCandles(product: string, granularity: number): CandleFeed {
  const [raw, setRaw] = useState<{ candles: Candle[]; aggregateTo: number | null }>({ candles: [], aggregateTo: null })
  const [status, setStatus] = useState<CandleFeed['status']>('loading')
  const [error, setError] = useState<string | null>(null)
  const [updatedAt, setUpdatedAt] = useState<number | null>(null)
  const [provider, setProvider] = useState<Provider>('binance')
  const [nonce, setNonce] = useState(0)
  const active = useRef<{ provider: Provider; plan: Plan }>({ provider: 'binance', plan: planFor('binance', granularity) })

  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    setStatus('loading')
    setError(null)
    setRaw({ candles: [], aggregateTo: null })

    async function load() {
      let lastError: unknown = null
      for (const p of ['binance', 'coinbase', 'kraken'] as const) {
        try {
          const plan = planFor(p, granularity)
          const candles = await fetchHistory(p, product, plan, signal)
          if (signal.aborted) return
          if (candles.length < 30) throw new Error('Not enough market data')
          active.current = { provider: p, plan }
          setProvider(p)
          setRaw({ candles, aggregateTo: plan.aggregateTo })
          setStatus('ready')
          setUpdatedAt(Date.now())
          return
        } catch (e) {
          if (signal.aborted) return
          lastError = e
        }
      }
      setError(lastError instanceof Error ? lastError.message : 'Could not load market data')
      setStatus('error')
    }

    async function poll() {
      try {
        const { provider: p, plan } = active.current
        const latest = await fetchLatest(p, product, plan, signal)
        if (signal.aborted) return
        setRaw((prev) => (prev.candles.length ? { ...prev, candles: merge(prev.candles, latest) } : prev))
        setUpdatedAt(Date.now())
      } catch {
        // A missed poll keeps the last good data on screen; the age indicator shows staleness.
      }
    }

    void load()
    const timer = setInterval(() => void poll(), POLL_MS)
    return () => {
      controller.abort()
      clearInterval(timer)
    }
  }, [product, granularity, nonce])

  const candles = useMemo(() => (raw.aggregateTo ? aggregate(raw.candles, raw.aggregateTo) : raw.candles), [raw])
  const refresh = useCallback(() => setNonce((n) => n + 1), [])
  return { candles, status, error, updatedAt, source: PROVIDER_NAME[provider], refresh }
}
