// 把实况 / 逐时预报换算成“实景天气场景”：天气类型 + 一天中的光线时段。
import { bodyPosition } from './astro'
import type { Forecast } from './types'

export type FxKind = 'clear' | 'partly' | 'cloudy' | 'overcast' | 'fog' | 'drizzle' | 'rain' | 'snow' | 'sleet' | 'thunder'
export type Tod = 'night' | 'blue' | 'golden' | 'day'

export interface Scene {
  kind: FxKind
  tod: Tod
  label: string
  temp: number | null
  wind: number
  cloud: number
  low: number
  mid: number
  high: number
  /** 降水强度 mm/h（雪按水当量） */
  rate: number
  rh: number | null
  source: '实况' | '逐时预报' | '预览'
  time: string | null
}

export const FX_KINDS: { kind: FxKind; label: string }[] = [
  { kind: 'clear', label: '晴' },
  { kind: 'partly', label: '少云' },
  { kind: 'cloudy', label: '多云' },
  { kind: 'overcast', label: '阴' },
  { kind: 'fog', label: '雾' },
  { kind: 'drizzle', label: '毛毛雨' },
  { kind: 'rain', label: '雨' },
  { kind: 'sleet', label: '雨夹雪' },
  { kind: 'snow', label: '雪' },
  { kind: 'thunder', label: '雷阵雨' },
]
export const TODS: { tod: Tod; label: string }[] = [
  { tod: 'golden', label: '金山时刻' },
  { tod: 'day', label: '白天' },
  { tod: 'blue', label: '蓝调' },
  { tod: 'night', label: '夜晚' },
]

interface Raw {
  code: number | null
  cloud: number
  low: number
  mid: number
  high: number
  precip: number
  snowfall: number
  temp: number | null
  wind: number
  rh: number | null
  visibility?: number | null
}

export function classify(r: Raw): FxKind {
  const c = r.code ?? -1
  if (c >= 95) return 'thunder'
  if ((c >= 71 && c <= 77) || c === 85 || c === 86 || r.snowfall > 0.05) return 'snow'
  if ([56, 57, 66, 67].includes(c)) return 'sleet'
  if ((c >= 61 && c <= 65) || (c >= 80 && c <= 82) || r.precip >= 0.2) {
    if (r.temp != null && r.temp <= 0.5) return 'snow'
    if (r.temp != null && r.temp <= 2) return 'sleet'
    return 'rain'
  }
  if ((c >= 51 && c <= 55) || r.precip > 0) return 'drizzle'
  if (c === 45 || c === 48 || (r.visibility != null && r.visibility < 1000)) return 'fog'
  if (r.cloud >= 90) return 'overcast'
  if (r.cloud >= 55) return 'cloudy'
  if (r.cloud >= 20) return 'partly'
  return 'clear'
}

export function labelFor(kind: FxKind, tod: Tod, rate: number): string {
  switch (kind) {
    case 'clear':
      return tod === 'night' ? '晴夜' : '晴'
    case 'partly':
      return '少云'
    case 'cloudy':
      return '多云'
    case 'overcast':
      return '阴'
    case 'fog':
      return '雾'
    case 'drizzle':
      return '毛毛雨'
    case 'rain':
      return rate >= 4 ? '大雨' : rate >= 1.5 ? '中雨' : '小雨'
    case 'snow':
      return rate >= 2 ? '大雪' : rate >= 0.8 ? '中雪' : '小雪'
    case 'sleet':
      return '雨夹雪'
    case 'thunder':
      return '雷阵雨'
  }
}

/** 光线时段：按机位处太阳高度，金山窗口内一律算“金山时刻” */
export function timeOfDay(f: Forecast, now: Date): Tod {
  const inWindow = f.sessions.some((s) => now.getTime() >= Date.parse(s.window_start) && now.getTime() <= Date.parse(s.window_end))
  if (inWindow) return 'golden'
  const alt = bodyPosition('sun', now, { lat: f.site.lat, lon: f.site.lon, elevation: f.site.elevation }).altitude
  if (alt < -8) return 'night'
  if (alt < -2) return 'blue'
  if (alt < 6) return 'golden'
  return 'day'
}

function fromHourly(f: Forecast, now: Date): Raw & { time: string } | null {
  const h = f.hourly
  const t0 = Date.parse(`${h.time[0]}:00+08:00`)
  const i = Math.round((now.getTime() - t0) / 3600e3)
  if (i < 0 || i >= h.time.length) return null
  const n = (a: (number | null)[] | null | undefined) => a?.[i] ?? 0
  return {
    time: `${h.time[i]}:00+08:00`,
    code: h.weather_code[i] ?? null,
    cloud: n(h.cloud),
    low: n(h.low),
    mid: n(h.mid),
    high: n(h.high),
    precip: n(h.precip),
    snowfall: n(h.snowfall),
    temp: h.temp[i] ?? null,
    wind: n(h.wind),
    rh: h.rh[i] ?? null,
  }
}

/** 实况在 2 小时内就用实况，否则用逐时预报中“现在”这一小时 */
export function sceneFor(f: Forecast, now: Date, override?: { fx?: string | null; tod?: string | null }): Scene {
  const cur = f.current
  let raw: (Raw & { time: string }) | null = null
  let source: Scene['source'] = '实况'
  if (cur && Math.abs(now.getTime() - Date.parse(cur.time)) < 2 * 3600e3) {
    raw = {
      time: cur.time,
      code: cur.weather_code,
      cloud: cur.cloud,
      low: cur.low,
      mid: cur.mid,
      high: cur.high,
      precip: cur.precip,
      snowfall: cur.snowfall,
      temp: cur.temp,
      wind: cur.wind,
      rh: cur.rh,
      visibility: cur.visibility,
    }
  } else {
    raw = fromHourly(f, now)
    source = '逐时预报'
  }
  raw ??= { time: '', code: null, cloud: 0, low: 0, mid: 0, high: 0, precip: 0, snowfall: 0, temp: null, wind: 0, rh: null }

  let kind = classify(raw)
  let tod = timeOfDay(f, now)
  let rate = Math.max(raw.precip, raw.snowfall / 0.7)
  let { cloud, low, mid, high } = raw
  if (override?.fx && FX_KINDS.some((k) => k.kind === override.fx)) {
    kind = override.fx as FxKind
    source = '预览'
    ;({ cloud, low, mid, high, rate } = previewValues(kind))
  }
  if (override?.tod && TODS.some((t) => t.tod === override.tod)) {
    tod = override.tod as Tod
    source = '预览'
  }
  return {
    kind,
    tod,
    label: labelFor(kind, tod, rate),
    temp: raw.temp,
    wind: raw.wind,
    cloud,
    low,
    mid,
    high,
    rate,
    rh: raw.rh,
    source,
    time: raw.time || null,
  }
}

/** 预览各种天气时用的典型云量与强度 */
export function previewValues(kind: FxKind) {
  const v: Record<FxKind, { cloud: number; low: number; mid: number; high: number; rate: number }> = {
    clear: { cloud: 5, low: 0, mid: 0, high: 5, rate: 0 },
    partly: { cloud: 35, low: 30, mid: 15, high: 30, rate: 0 },
    cloudy: { cloud: 70, low: 55, mid: 50, high: 40, rate: 0 },
    overcast: { cloud: 100, low: 70, mid: 95, high: 80, rate: 0 },
    fog: { cloud: 100, low: 100, mid: 40, high: 10, rate: 0 },
    drizzle: { cloud: 95, low: 80, mid: 85, high: 60, rate: 0.3 },
    rain: { cloud: 100, low: 90, mid: 100, high: 80, rate: 2.5 },
    sleet: { cloud: 100, low: 85, mid: 100, high: 70, rate: 1.5 },
    snow: { cloud: 100, low: 70, mid: 100, high: 60, rate: 1.2 },
    thunder: { cloud: 100, low: 80, mid: 100, high: 100, rate: 6 },
  }
  return v[kind]
}

/** 场景整体参数：照片滤镜、遮罩、云层浓度 */
export function sceneLook(s: Scene) {
  const wet = s.kind === 'rain' || s.kind === 'drizzle' || s.kind === 'thunder' || s.kind === 'sleet'
  let brightness = 1
  let saturate = 1
  let contrast = 1
  if (s.kind === 'overcast' || s.kind === 'cloudy') {
    brightness *= s.kind === 'overcast' ? 0.82 : 0.92
    saturate *= s.kind === 'overcast' ? 0.55 : 0.8
  }
  if (wet) {
    brightness *= 0.7
    saturate *= 0.45
    contrast *= 0.92
  }
  if (s.kind === 'snow') {
    brightness *= 0.9
    saturate *= 0.5
    contrast *= 0.85
  }
  if (s.kind === 'fog') {
    brightness *= 1.02
    saturate *= 0.4
    contrast *= 0.65
  }
  if (s.tod === 'night') {
    brightness *= 0.32
    saturate *= 0.45
  } else if (s.tod === 'blue') {
    brightness *= 0.6
    saturate *= 0.65
  } else if (s.tod === 'day') {
    saturate *= 0.85
  }
  // 云层浓度：中云决定峰顶是否被遮，低云决定云海，高云决定卷云
  const precipVeil = wet || s.kind === 'snow' ? 0.35 : 0
  return {
    filter: `brightness(${brightness.toFixed(2)}) saturate(${saturate.toFixed(2)}) contrast(${contrast.toFixed(2)})`,
    midCloud: Math.min(1, Math.max(0, (s.mid - 12) / 60)),
    lowCloud: Math.min(1, Math.max(0, (s.low - 18) / 55)),
    highCloud: Math.min(1, Math.max(0, (s.high - 25) / 55)),
    fog: s.kind === 'fog' ? 0.85 : precipVeil,
    stars: s.tod === 'night' && s.cloud < 70 ? 1 - s.cloud / 70 : 0,
    glow: s.tod === 'golden' && s.mid < 70 && !wet ? 1 - s.mid / 100 : 0,
    windFactor: Math.min(2.5, 0.5 + s.wind / 15),
  }
}
