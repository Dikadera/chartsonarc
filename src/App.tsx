import { AlertTriangle, Loader2 } from 'lucide-react'
import { useCallback, useMemo, useState } from 'react'
import { AdminPage } from '@/components/AdminPage'
import { AuthPage } from '@/components/AuthPage'
import { BiasCard } from '@/components/BiasCard'
import { Chart } from '@/components/chart/Chart'
import { EventFeed } from '@/components/EventFeed'
import { FreePromoBanner } from '@/components/FreePromo'
import { Header, type AppView } from '@/components/Header'
import { LayerBar } from '@/components/LayerBar'
import { MarketBar } from '@/components/MarketBar'
import { SetupsPanel } from '@/components/SetupsPanel'
import { AuthProvider, useAuth } from '@/context/AuthContext'
import { PRODUCTS, useCandles } from '@/hooks/useCandles'
import { DEFAULT_LAYERS, type LayerKey } from '@/lib/layers'
import { analyze } from '@/smc'

const DAY = 86400

function AppContent() {
  const { user, loading } = useAuth()
  const [view, setView] = useState<AppView>('charts')
  const [product, setProduct] = useState('BTC-USD')
  const [granularity, setGranularity] = useState(3600)
  const [layers, setLayers] = useState<ReadonlySet<LayerKey>>(() => new Set(DEFAULT_LAYERS))
  const [selectedId, setSelectedId] = useState<string | null>(null)

  const feed = useCandles(product, granularity)
  const analysis = useMemo(() => analyze(feed.candles), [feed.candles])

  const selected = analysis.setups.find((s) => s.id === selectedId) ?? analysis.setups[0] ?? null

  const toggle = useCallback((key: LayerKey) => {
    setLayers((prev) => {
      const next = new Set(prev)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  }, [])

  const { price, changePct } = useMemo(() => {
    const c = feed.candles
    if (c.length === 0) return { price: null, changePct: null }
    const last = c[c.length - 1]
    let ref: number | null = null
    for (let i = c.length - 1; i >= 0; i--) {
      if (c[i].time <= last.time - DAY) {
        ref = c[i].close
        break
      }
    }
    return { price: last.close, changePct: ref ? ((last.close - ref) / ref) * 100 : null }
  }, [feed.candles])

  const symbol = product.split('-')[0]
  const marketName = PRODUCTS.find((p) => p.id === product)?.label ?? symbol


  return (
    <div className="min-h-screen">
      <Header view={view} onNavigate={setView} />
      {loading ? (
        <div className="grid min-h-[60vh] place-items-center text-sm text-subtle">
          <span className="inline-flex items-center gap-2">
            <Loader2 size={18} className="animate-spin" aria-hidden /> Loading...
          </span>
        </div>
      ) : !user ? (
        <AuthPage />
      ) : view === 'admin' ? (
        <AdminPage onBack={() => setView('charts')} />
      ) : (
        <>
          <FreePromoBanner />

      <main className="mx-auto grid max-w-[1500px] gap-6 px-4 py-6 sm:px-6 lg:grid-cols-[minmax(0,1fr)_390px]">
        <div className="min-w-0 space-y-6">
          <section className="glass rounded-3xl p-4 sm:p-5">
            <MarketBar
              product={product}
              granularity={granularity}
              onProduct={setProduct}
              onGranularity={setGranularity}
              price={price}
              changePct={changePct}
              status={feed.status}
              updatedAt={feed.updatedAt}
              source={feed.source}
              onRefresh={feed.refresh}
            />
            <div className="mt-4">
              <LayerBar active={layers} onToggle={toggle} />
            </div>
            <div className="mt-3 h-[min(62vh,640px)] min-h-[340px]">
              {feed.candles.length > 0 ? (
                <Chart key={`${product}-${granularity}`} analysis={analysis} layers={layers} setup={selected} granularity={granularity} />
              ) : feed.status === 'error' ? (
                <div className="grid h-full place-items-center rounded-2xl bg-bg/40 p-6 text-center">
                  <div>
                    <AlertTriangle className="mx-auto text-down" size={26} aria-hidden />
                    <p className="mt-3 text-sm font-semibold text-ink">Could not load {marketName} candles</p>
                    <p className="mt-1 text-sm text-subtle">{feed.error}</p>
                    <button type="button" onClick={feed.refresh} className="mt-4 min-h-11 rounded-full border border-line px-5 text-sm font-semibold text-ink hover:bg-surface-strong">
                      Try again
                    </button>
                  </div>
                </div>
              ) : (
                <div className="grid h-full place-items-center rounded-2xl bg-bg/40 text-sm text-subtle">
                  <span className="inline-flex items-center gap-2">
                    <Loader2 size={16} className="animate-spin" aria-hidden /> Loading {marketName} candles
                  </span>
                </div>
              )}
            </div>
          </section>

          <EventFeed analysis={analysis} />
        </div>

        <aside className="space-y-6 lg:sticky lg:top-24 lg:max-h-[calc(100dvh-7rem)] lg:self-start lg:overflow-y-auto lg:pr-1">
          <BiasCard a={analysis} />
          <SetupsPanel analysis={analysis} symbol={symbol} selectedId={selected?.id ?? null} onSelect={setSelectedId} />
        </aside>
      </main>

          <footer className="mx-auto max-w-[1500px] px-4 pb-10 text-xs leading-relaxed text-subtle sm:px-6">
            Market data from Binance, with Coinbase and Kraken as backup. Analysis is educational and not financial advice.
          </footer>
        </>
      )}
    </div>
  )
}

export default function App() {
  return (
    <AuthProvider>
      <AppContent />
    </AuthProvider>
  )
}
