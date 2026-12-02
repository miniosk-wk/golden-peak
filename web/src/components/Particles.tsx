import { useEffect, useRef } from 'react'
import type { FxKind } from '../lib/weather'

interface Props {
  kind: FxKind
  /** 降水强度 mm/h */
  rate: number
  /** 风速 km/h，决定雨丝倾斜与雪花横漂 */
  wind: number
  compact?: boolean
  night?: boolean
}

interface P {
  x: number
  y: number
  v: number
  len: number
  r: number
  a: number
  phase: number
  snow: boolean
}

/** 雨、雪、雨夹雪粒子。离开屏幕或页面隐藏时暂停；系统开启“减少动态效果”时只画静帧。 */
export default function Particles({ kind, rate, wind, compact, night }: Props) {
  const ref = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = ref.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    let W = 0
    let H = 0
    let parts: P[] = []
    let raf = 0
    let last = 0
    let visible = true

    const isRain = kind === 'rain' || kind === 'drizzle' || kind === 'thunder'
    const isSnow = kind === 'snow'
    const isSleet = kind === 'sleet'
    const slant = Math.max(-0.45, Math.min(0.45, wind / 70)) // 雨丝斜率

    const make = (initial: boolean): P => {
      const snow = isSnow || (isSleet && Math.random() < 0.5)
      const drizzle = kind === 'drizzle'
      return {
        x: Math.random() * (W + 80) - 40,
        y: initial ? Math.random() * H : -20 - Math.random() * 40,
        v: snow ? 28 + Math.random() * 55 : drizzle ? 380 + Math.random() * 200 : 650 + Math.random() * 450,
        len: drizzle ? 5 + Math.random() * 6 : 11 + Math.random() * 14,
        r: snow ? 0.8 + Math.random() * 2.4 : 0,
        a: snow ? 0.45 + Math.random() * 0.5 : drizzle ? 0.18 + Math.random() * 0.2 : 0.22 + Math.random() * 0.3,
        phase: Math.random() * Math.PI * 2,
        snow,
      }
    }

    const resize = () => {
      const rect = canvas.getBoundingClientRect()
      W = rect.width
      H = rect.height
      canvas.width = Math.round(W * dpr)
      canvas.height = Math.round(H * dpr)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      const area = (W * H) / (375 * 420)
      const intensity = isSnow ? 0.6 + Math.min(1.6, rate) : 0.55 + Math.min(1.8, rate / 2)
      const base = isSnow ? 90 : kind === 'drizzle' ? 110 : isSleet ? 100 : 120
      const n = Math.round(base * intensity * area * (compact ? 0.55 : 1))
      parts = Array.from({ length: Math.max(12, Math.min(420, n)) }, () => make(true))
    }

    const draw = (dt: number) => {
      ctx.clearRect(0, 0, W, H)
      const rainColor = night ? '170,190,225' : '220,232,255'
      ctx.lineCap = 'round'
      for (const p of parts) {
        if (p.snow) {
          p.phase += dt * 1.6
          p.y += p.v * dt
          p.x += (Math.sin(p.phase) * 18 + wind * 0.8) * dt
          ctx.beginPath()
          ctx.fillStyle = `rgba(255,255,255,${night ? p.a * 0.7 : p.a})`
          ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2)
          ctx.fill()
        } else {
          p.y += p.v * dt
          p.x += p.v * slant * dt
          ctx.beginPath()
          ctx.strokeStyle = `rgba(${rainColor},${p.a})`
          ctx.lineWidth = kind === 'drizzle' ? 0.7 : 1
          ctx.moveTo(p.x, p.y)
          ctx.lineTo(p.x - p.len * slant, p.y - p.len)
          ctx.stroke()
        }
        if (p.y > H + 20 || p.x < -60 || p.x > W + 60) Object.assign(p, make(false))
      }
    }

    const loop = (t: number) => {
      const dt = last ? Math.min(0.05, (t - last) / 1000) : 0.016
      last = t
      draw(dt)
      if (visible && !document.hidden) raf = requestAnimationFrame(loop)
      else raf = 0
    }
    const start = () => {
      if (reduce) {
        draw(0)
        return
      }
      if (!raf && visible && !document.hidden) {
        last = 0
        raf = requestAnimationFrame(loop)
      }
    }

    resize()
    start()
    const ro = new ResizeObserver(() => {
      resize()
      if (reduce) draw(0)
    })
    ro.observe(canvas)
    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting
      start()
    })
    io.observe(canvas)
    const onVis = () => start()
    document.addEventListener('visibilitychange', onVis)
    return () => {
      cancelAnimationFrame(raf)
      ro.disconnect()
      io.disconnect()
      document.removeEventListener('visibilitychange', onVis)
    }
  }, [kind, rate, wind, compact, night])

  if (!['rain', 'drizzle', 'thunder', 'snow', 'sleet'].includes(kind)) return null
  return <canvas ref={ref} className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden />
}
