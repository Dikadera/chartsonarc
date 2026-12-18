export interface Candle {
  /** Unix seconds, candle open time */
  time: number
  open: number
  high: number
  low: number
  close: number
  volume: number
}

export type Dir = 'bull' | 'bear'

export interface Pivot {
  index: number
  time: number
  price: number
  kind: 'high' | 'low'
  /** Market-structure label relative to the previous pivot of the same kind */
  label?: 'HH' | 'LH' | 'HL' | 'LL' | 'EQ'
}

export interface StructureEvent {
  kind: 'BOS' | 'CHoCH'
  dir: Dir
  /** Price level that was broken */
  level: number
  /** Index of the pivot whose level was broken */
  pivotIndex: number
  /** Index of the candle that closed through the level */
  index: number
  /** Index of the extreme that powered the move (start of the leg) */
  originIndex: number
}

export interface LiquidityPool {
  kind: 'EQH' | 'EQL'
  level: number
  /** Pivot indices that form the pool */
  indices: number[]
  /** Index from which the pool is tradable (last member confirmed) */
  validFrom: number
  swept: boolean
  sweptIndex?: number
}

export interface Sweep {
  /** buyside = highs taken, sellside = lows taken */
  side: 'buyside' | 'sellside'
  level: number
  source: 'swing' | 'equal'
  /** Index of the pivot (or last pool member) that formed the level */
  levelIndex: number
  /** Candle that wicked through and closed back inside */
  index: number
  /** Extreme reached by the wick */
  extreme: number
}

export interface Fvg {
  dir: Dir
  top: number
  bottom: number
  /** Index of the first candle of the 3-candle pattern */
  startIndex: number
  /** Index of the middle (displacement) candle */
  index: number
  status: 'open' | 'partial' | 'filled'
  filledIndex?: number
}

export interface OrderBlock {
  dir: Dir
  top: number
  bottom: number
  index: number
  /** Structure event candle that confirmed the block */
  breakIndex: number
  status: 'fresh' | 'tested' | 'broken'
  testedIndex?: number
  brokenIndex?: number
  withFvg: boolean
  fromChoch: boolean
}

export interface Breaker {
  dir: Dir
  top: number
  bottom: number
  /** Index of the original order block candle */
  originIndex: number
  /** Candle that closed through the original block */
  formedIndex: number
  status: 'waiting' | 'retested' | 'invalid'
  retestIndex?: number
  sweptLiquidity: boolean
}

export interface Inducement {
  /** Direction of the order block this inducement protects */
  dir: Dir
  level: number
  /** Candle index of the minor swing */
  index: number
  /** Taken means price already swept it on the way to the block */
  taken: boolean
  takenIndex?: number
  /** Index of the order block candle this inducement belongs to */
  poiIndex: number
}

export interface DealingRange {
  high: number
  low: number
  eq: number
  highIndex: number
  lowIndex: number
  zone: 'premium' | 'discount' | 'equilibrium'
  /** 0 = range low, 1 = range high */
  position: number
}

export type SetupSource = 'Order block' | 'Breaker block' | 'Fair value gap'

export interface Setup {
  id: string
  dir: Dir
  source: SetupSource
  zoneTop: number
  zoneBottom: number
  zoneIndex: number
  entry: number
  stop: number
  tp1: number
  tp2: number
  tp1Label: string
  tp2Label: string
  rr1: number
  rr2: number
  score: number
  grade: 'A' | 'B' | 'C'
  state: 'in-zone' | 'approaching' | 'pending'
  /** Distance from current price to entry, in ATR */
  distanceAtr: number
  reasons: string[]
}

export interface SmcAnalysis {
  candles: Candle[]
  atr: number
  price: number
  trend: Dir | null
  pivots: Pivot[]
  events: StructureEvent[]
  pools: LiquidityPool[]
  sweeps: Sweep[]
  fvgs: Fvg[]
  orderBlocks: OrderBlock[]
  breakers: Breaker[]
  inducements: Inducement[]
  range: DealingRange | null
  setups: Setup[]
  narrative: string[]
}
