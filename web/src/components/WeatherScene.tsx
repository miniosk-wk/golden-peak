import { useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import Particles from './Particles'
import { sceneLook, type Scene } from '../lib/weather'
import { photoUrl, type SiteCfg } from '../lib/data'

interface Props {
  site: SiteCfg
  scene: Scene
  compact?: boolean
  className?: string
  children?: ReactNode
}

/** 伪随机：同一机位每次渲染的云朵、星星位置一致 */
function rng(seed: number) {
  let s = seed >>> 0
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 2 ** 32
  }
}
const hash = (str: string) => [...str].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7)

const CLOUD_RGB: Record<Scene['tod'], string> = {
  day: '248,250,255',
  golden: '255,228,200',
  blue: '172,182,214',
  night: '92,102,134',
}

/**
 * 实景天气：机位照片 + 按实时天气叠加的特效层。
 * 中云带放在照片里的峰顶高度（遮峰），低云带放在峰下（云海），高云是顶部的卷云。
 */
export default function WeatherScene({ site, scene, compact, className = '', children }: Props) {
  const look = sceneLook(scene)
  const box = useRef<HTMLDivElement>(null)
  const [peakPx, setPeakPx] = useState<number | null>(null)
  const [natural, setNatural] = useState<{ w: number; h: number } | null>(null)
  const posY = parseFloat(site.photo.position.split(' ')[1] ?? '50') / 100

  // 把“照片中峰顶的纵向比例”换算成容器内的像素位置（object-fit: cover 会裁切）
  useLayoutEffect(() => {
    const el = box.current
    if (!el || !natural) return
    const calc = () => {
      const W = el.clientWidth
      const H = el.clientHeight
      const s = Math.max(W / natural.w, H / natural.h)
      const rh = natural.h * s
      const off = (H - rh) * posY
      setPeakPx(off + site.photo.peak_y * rh)
    }
    calc()
    const ro = new ResizeObserver(calc)
    ro.observe(el)
    return () => ro.disconnect()
  }, [natural, posY, site.photo.peak_y])

  const peak = peakPx ?? 0
  const seed = hash(site.id)
  const stars = useMemo(() => {
    const r = rng(seed + 11)
    return Array.from({ length: compact ? 26 : 60 }, () => ({
      x: r() * 100,
      y: r() * 42,
      s: r() < 0.15 ? 2 : 1,
      d: r() * 4,
      t: 2.5 + r() * 3,
    }))
  }, [seed, compact])

  const cloudRgb = scene.kind === 'overcast' || scene.kind === 'rain' || scene.kind === 'thunder' || scene.kind === 'drizzle'
    ? scene.tod === 'night' ? '70,76,92' : '196,202,214'
    : CLOUD_RGB[scene.tod]
  const wet = ['rain', 'drizzle', 'thunder', 'sleet', 'snow'].includes(scene.kind)

  return (
    <div ref={box} className={`scene relative isolate overflow-hidden bg-[#0a0f1c] ${className}`} data-tod={scene.tod} data-kind={scene.kind}>
      <img
        src={photoUrl(site)}
        alt={`${site.name}实景`}
        className="scene-photo absolute inset-0 h-full w-full object-cover"
        style={{ objectPosition: site.photo.position, filter: look.filter }}
        onLoad={(e) => setNatural({ w: e.currentTarget.naturalWidth, h: e.currentTarget.naturalHeight })}
        decoding="async"
      />
      <div className={`scene-tint absolute inset-0 tint-${scene.tod}`} />
      {peakPx != null && (
        <>
          {look.glow > 0 && (
            <div
              className="scene-glow absolute inset-x-0"
              style={{ top: peak - 140, height: 300, opacity: 0.35 + look.glow * 0.65 }}
            />
          )}
          {look.stars > 0 && (
            <div className="absolute inset-x-0 top-0" style={{ height: Math.max(peak, 60), opacity: look.stars }}>
              {stars.map((s, i) => (
                <span
                  key={i}
                  className="star absolute rounded-full bg-white"
                  style={{ left: `${s.x}%`, top: `${(s.y / 42) * 100}%`, width: s.s, height: s.s, animationDelay: `${s.d}s`, animationDuration: `${s.t}s` }}
                />
              ))}
            </div>
          )}
          {look.highCloud > 0 && (
            <CloudBand seed={seed + 1} top={-10} height={Math.max(80, peak * 0.9)} opacity={look.highCloud * 0.55} rgb={cloudRgb} duration={170 / look.windFactor} thin />
          )}
          {look.midCloud > 0 && (
            <CloudBand seed={seed + 2} top={peak - 70} height={170} opacity={look.midCloud} rgb={cloudRgb} duration={95 / look.windFactor} dense={look.midCloud > 0.75} />
          )}
          {look.lowCloud > 0 && (
            <CloudBand seed={seed + 3} top={peak + 90} height={compact ? 140 : 220} opacity={look.lowCloud * 0.9} rgb={cloudRgb} duration={130 / look.windFactor} dense reverse />
          )}
        </>
      )}
      {look.fog > 0 && <div className="scene-fog absolute inset-0" style={{ opacity: look.fog }} />}
      {wet && <Particles kind={scene.kind} rate={scene.rate} wind={scene.wind} compact={compact} night={scene.tod === 'night'} />}
      {scene.kind === 'thunder' && <div className="scene-flash pointer-events-none absolute inset-0" />}
      <div className="scene-shade pointer-events-none absolute inset-0" />
      <div className="relative z-10 h-full">{children}</div>
    </div>
  )
}

function CloudBand(props: {
  seed: number
  top: number
  height: number
  opacity: number
  rgb: string
  duration: number
  dense?: boolean
  thin?: boolean
  reverse?: boolean
}) {
  const { seed, top, height, opacity, rgb, duration, dense, thin, reverse } = props
  const puffs = useMemo(() => {
    const r = rng(seed)
    const n = thin ? 7 : dense ? 16 : 10
    return Array.from({ length: n }, (_, i) => ({
      x: (i / n) * 100 + r() * (100 / n),
      y: 15 + r() * 55,
      w: thin ? 40 + r() * 45 : 22 + r() * 30,
      h: thin ? 6 + r() * 8 : 28 + r() * 40,
      a: thin ? 0.55 + r() * 0.4 : 0.75 + r() * 0.25,
    }))
  }, [seed, dense, thin])
  const group = (k: string) => (
    <div key={k} className="relative h-full w-1/2 shrink-0">
      {puffs.map((p, i) => (
        <span
          key={i}
          className="absolute"
          style={{
            left: `${p.x - p.w / 2}%`,
            top: `${p.y - p.h / 2}%`,
            width: `${p.w}%`,
            height: `${p.h}%`,
            background: `radial-gradient(closest-side, rgba(${rgb},${p.a}), rgba(${rgb},${p.a * 0.45}) 55%, rgba(${rgb},0))`,
          }}
        />
      ))}
    </div>
  )
  return (
    <div className="pointer-events-none absolute inset-x-0 overflow-hidden" style={{ top, height, opacity, filter: `blur(${thin ? 3 : 5}px)` }}>
      <div
        className="cloud-track flex h-full"
        style={{ width: '200%', animationDuration: `${duration}s`, animationDirection: reverse ? 'reverse' : 'normal' }}
      >
        {group('a')}
        {group('b')}
      </div>
    </div>
  )
}
