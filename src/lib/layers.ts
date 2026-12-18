export type LayerKey =
  | 'structure'
  | 'swings'
  | 'range'
  | 'liquidity'
  | 'sweeps'
  | 'inducement'
  | 'fvg'
  | 'ob'
  | 'breaker'
  | 'setup'

export interface LayerDef {
  key: LayerKey
  label: string
  hint: string
}

export const LAYERS: LayerDef[] = [
  { key: 'structure', label: 'BOS / CHoCH', hint: 'Breaks of structure and changes of character, confirmed by candle close' },
  { key: 'swings', label: 'Swings', hint: 'HH, HL, LH and LL swing labels' },
  { key: 'range', label: 'Premium / Discount', hint: 'Current dealing range split at equilibrium' },
  { key: 'sweeps', label: 'Sweeps', hint: 'Wicks that took liquidity and closed back inside' },
  { key: 'liquidity', label: 'EQH / EQL', hint: 'Equal highs and lows where stops cluster' },
  { key: 'inducement', label: 'Inducement', hint: 'Minor pullback levels that trap early entries' },
  { key: 'fvg', label: 'FVG', hint: 'Open fair value gaps' },
  { key: 'ob', label: 'Order blocks', hint: 'Last opposing candle before the structure break' },
  { key: 'breaker', label: 'Breakers', hint: 'Failed order blocks that flipped polarity' },
  { key: 'setup', label: 'Trade setup', hint: 'Entry, stop and targets for the selected idea' },
]


export const UP = '#8dd89f'
export const DOWN = '#e86d7a'
export const ACCENT = '#acc6e9'
export const MUTED = '#94a3b8'
export const BG = '#0d1b2f'

/** A readable starting point; the rest are one tap away. */
export const DEFAULT_LAYERS: LayerKey[] = ['structure', 'range', 'sweeps', 'fvg', 'ob', 'setup']
