# ChartsOnArc: project notes

Smart money concepts (SMC) trading analysis app. Everything is currently free for everyone: no sign-up, no wallet.

## Layout

- `src/smc/`: pure TypeScript analysis engine (pivots, structure, liquidity and sweeps, FVG, order blocks, breakers, inducement, dealing range, setups). Covered by `bun test src`.
- `src/components/chart/`: SVG candlestick chart and SMC overlays.
- `src/hooks/`: `useCandles` (public candles: Binance first, then Coinbase, then Kraken), `useAccess` (reads Pro status, plans, USDC balance), `usePurchase` (allowance then purchase).
- `contracts/ChartsAccess.sol`: pass contract. `purchase(planId, maxPrice, minDuration)`.

## Decisions

- No wallet code. Wagmi, viem and ConnectKit were removed, which also shrank the bundle a lot for phones. Accounts (Firebase Authentication plus Firestore) and card or local payments are planned next.
- The Arc Testnet `ChartsAccess` contract stays deployed at `0x711fc818afe3e423fa580d2ce32a884b0524d7a9` (owner and treasury `0x05c950D2EE2507678c71492a27eE1fe593CAC546`, weekly 2 USDC and monthly 5 USDC plans). The app no longer calls it; the source is in `contracts/`.
- When paid plans return, gate Pro on a server, not only in the UI, because the analysis runs in the browser.
- Market data: Binance public mirror first, then Coinbase, then Kraken. Some Binance hosts block certain regions.

## SMC rules (src/smc)

- BOS: close beyond the structural high (low) of the current trend. Lower pullback highs and higher pullback lows are internal and never count.
- CHoCH: close beyond the protected level, the swing that launched the last break. Each break moves the protected level to the extreme that powered it.
- Inducement: tied to an order block. It is the nearest minor swing between price and the block (lowest minor low above a demand block, highest minor high below a supply block). Unswept means resting, swept before the first tap means taken.
- Setup stops: beyond the whole zone and the sweep wick behind it, plus a buffer of at least 0.35 ATR, and never closer than 1.25 ATR to entry.
