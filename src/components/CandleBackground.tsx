import { useEffect, useRef } from 'react'

interface Candle {
  open: number
  close: number
  high: number
  low: number
}

export function CandleBackground() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    let animId = 0
    let width = 0
    let height = 0

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      width = window.innerWidth
      height = window.innerHeight
      canvas.width = width * dpr
      canvas.height = height * dpr
      canvas.style.width = `${width}px`
      canvas.style.height = `${height}px`
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    }

    resize()
    window.addEventListener('resize', resize)

    // Generate initial realistic candlestick series
    const candles: Candle[] = []
    let price = 0.5
    const nextCandle = (): Candle => {
      const open = price
      const drift = (Math.random() - 0.485) * 0.08
      const close = Math.max(0.15, Math.min(0.85, open + drift))
      const high = Math.min(0.92, Math.max(open, close) + Math.random() * 0.05)
      const low = Math.max(0.08, Math.min(open, close) - Math.random() * 0.05)
      price = close
      return { open, close, high, low }
    }

    const totalCandles = 80
    for (let i = 0; i < totalCandles; i++) {
      candles.push(nextCandle())
    }

    let offset = 0
    const candleStep = 26
    const candleWidth = 10
    const speed = 0.35

    const draw = () => {
      ctx.clearRect(0, 0, width, height)

      // Subtle radial glow in the center
      const bgGrad = ctx.createRadialGradient(
        width * 0.5,
        height * 0.45,
        40,
        width * 0.5,
        height * 0.5,
        Math.max(width, height) * 0.7,
      )
      bgGrad.addColorStop(0, 'rgba(34, 197, 94, 0.07)')
      bgGrad.addColorStop(0.5, 'rgba(15, 23, 42, 0.02)')
      bgGrad.addColorStop(1, 'rgba(2, 6, 23, 0)')
      ctx.fillStyle = bgGrad
      ctx.fillRect(0, 0, width, height)

      // Subtle grid lines
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.05)'
      ctx.lineWidth = 1
      const gridSize = 64
      for (let x = -(offset % gridSize); x < width; x += gridSize) {
        ctx.beginPath()
        ctx.moveTo(x, 0)
        ctx.lineTo(x, height)
        ctx.stroke()
      }
      for (let y = 0; y < height; y += gridSize) {
        ctx.beginPath()
        ctx.moveTo(0, y)
        ctx.lineTo(width, y)
        ctx.stroke()
      }

      offset += speed
      if (offset >= candleStep) {
        offset -= candleStep
        candles.shift()
        candles.push(nextCandle())
      }

      const chartTop = height * 0.14
      const chartHeight = height * 0.72

      // Draw smooth moving average / trendline
      ctx.beginPath()
      candles.forEach((c, i) => {
        const x = i * candleStep - offset + candleWidth / 2
        const mid = (c.open + c.close) / 2
        const y = chartTop + (1 - mid) * chartHeight
        if (i === 0) ctx.moveTo(x, y)
        else ctx.lineTo(x, y)
      })
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.22)'
      ctx.lineWidth = 2
      ctx.stroke()

      // Draw candlesticks
      candles.forEach((c, i) => {
        const x = i * candleStep - offset
        if (x < -candleStep || x > width + candleStep) return

        const isUp = c.close >= c.open
        const color = isUp ? 'rgba(34, 197, 94, 0.32)' : 'rgba(239, 68, 68, 0.28)'
        const wickColor = isUp ? 'rgba(34, 197, 94, 0.42)' : 'rgba(239, 68, 68, 0.38)'

        const yHigh = chartTop + (1 - c.high) * chartHeight
        const yLow = chartTop + (1 - c.low) * chartHeight
        const yOpen = chartTop + (1 - c.open) * chartHeight
        const yClose = chartTop + (1 - c.close) * chartHeight

        // Wick
        ctx.strokeStyle = wickColor
        ctx.lineWidth = 1.5
        ctx.beginPath()
        ctx.moveTo(x + candleWidth / 2, yHigh)
        ctx.lineTo(x + candleWidth / 2, yLow)
        ctx.stroke()

        // Body
        const bodyTop = Math.min(yOpen, yClose)
        const bodyHeight = Math.max(3, Math.abs(yClose - yOpen))
        ctx.fillStyle = color
        ctx.fillRect(x, bodyTop, candleWidth, bodyHeight)
      })

      animId = requestAnimationFrame(draw)
    }

    animId = requestAnimationFrame(draw)

    return () => {
      cancelAnimationFrame(animId)
      window.removeEventListener('resize', resize)
    }
  }, [])

  return (
    <canvas
      ref={canvasRef}
      aria-hidden
      className="pointer-events-none fixed inset-0 z-0 h-full w-full"
    />
  )
}

