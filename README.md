# ChartsOnArc

A trading analysis platform built around smart money concepts (SMC). It reads live candles and marks market structure, liquidity and imbalance so traders can plan entries with clear stops and targets. Everything is free and needs no sign-up or wallet.

Built with [Arc Studio](https://studio.arc.io)

## What you get

- Live candlestick chart for BTC, ETH, SOL, XRP, LINK, Gold (PAXG), HYPE, QNT, ZEC and NEAR on 5m, 15m, 1H, 4H, 6H and 1D.
- Layers: BOS and CHoCH, swing labels (HH, HL, LH, LL), premium and discount zones, liquidity sweeps, equal highs and lows, inducement, fair value gaps, order blocks and breaker blocks.
- Ranked trade setups with entry, stop, two targets, a grade, the reasons behind it, and a position size calculator.
- Works on phones: swipe the controls, drag to pan, pinch to zoom.

## Tech stack

React, TypeScript, Vite and Tailwind CSS. Market data from the public Binance API, with Coinbase Exchange and Kraken as backups. The Solidity access contract in `contracts/` is kept for later and is not used by the app.

## Development

Prerequisite: [Bun](https://bun.sh).

```bash
bun install
bun run dev        # http://localhost:5173
bun run build      # typecheck and production build
bun run check      # lint and typecheck
bun test           # analysis engine tests
```

### Environment variables

None.
