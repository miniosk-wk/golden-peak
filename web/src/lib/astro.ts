// 天文计算：抓取脚本与前端共用。所有对外时间均为 JS Date（UTC 内部表示），显示时再按北京时间格式化。
import * as A from 'astronomy-engine'

export interface GeoPoint {
  lat: number
  lon: number
  elevation: number
}

const DEG = Math.PI / 180
const R_EARTH_KM = 6371

/** 北京时间某日 00:00 对应的 Date */
export function beijingMidnight(dateStr: string): Date {
  return new Date(`${dateStr}T00:00:00+08:00`)
}

/** Date → 北京时间 YYYY-MM-DD */
export function beijingDateStr(d: Date): string {
  const t = new Date(d.getTime() + 8 * 3600e3)
  return t.toISOString().slice(0, 10)
}

export function addDays(dateStr: string, n: number): string {
  return beijingDateStr(new Date(beijingMidnight(dateStr).getTime() + n * 86400e3 + 12 * 3600e3))
}

/** 大圆方位角（度，北=0 顺时针） */
export function bearing(from: { lat: number; lon: number }, to: { lat: number; lon: number }): number {
  const φ1 = from.lat * DEG
  const φ2 = to.lat * DEG
  const Δλ = (to.lon - from.lon) * DEG
  const y = Math.sin(Δλ) * Math.cos(φ2)
  const x = Math.cos(φ1) * Math.sin(φ2) - Math.sin(φ1) * Math.cos(φ2) * Math.cos(Δλ)
  return (Math.atan2(y, x) / DEG + 360) % 360
}

/** 大圆距离（km） */
export function distanceKm(a: { lat: number; lon: number }, b: { lat: number; lon: number }): number {
  const φ1 = a.lat * DEG
  const φ2 = b.lat * DEG
  const dφ = φ2 - φ1
  const dλ = (b.lon - a.lon) * DEG
  const h = Math.sin(dφ / 2) ** 2 + Math.cos(φ1) * Math.cos(φ2) * Math.sin(dλ / 2) ** 2
  return 2 * R_EARTH_KM * Math.asin(Math.sqrt(h))
}

/** 从某点沿方位角走 distKm 后的位置 */
export function destination(from: { lat: number; lon: number }, bearingDeg: number, distKm: number) {
  const δ = distKm / R_EARTH_KM
  const θ = bearingDeg * DEG
  const φ1 = from.lat * DEG
  const λ1 = from.lon * DEG
  const φ2 = Math.asin(Math.sin(φ1) * Math.cos(δ) + Math.cos(φ1) * Math.sin(δ) * Math.cos(θ))
  const λ2 = λ1 + Math.atan2(Math.sin(θ) * Math.sin(δ) * Math.cos(φ1), Math.cos(δ) - Math.sin(φ1) * Math.sin(φ2))
  return { lat: φ2 / DEG, lon: ((λ2 / DEG + 540) % 360) - 180 }
}

/** 两个方位角之间的夹角（0–180） */
export function angleBetween(a: number, b: number): number {
  const d = Math.abs(((a - b) % 360) + 360) % 360
  return d > 180 ? 360 - d : d
}

function observer(p: GeoPoint) {
  return new A.Observer(p.lat, p.lon, p.elevation)
}

/** 太阳/月亮的地平坐标（不含大气折射） */
export function bodyPosition(body: 'sun' | 'moon', date: Date, p: GeoPoint) {
  const b = body === 'sun' ? A.Body.Sun : A.Body.Moon
  const obs = observer(p)
  const eq = A.Equator(b, date, obs, true, true)
  const hor = A.Horizon(date, obs, eq.ra, eq.dec)
  return { azimuth: hor.azimuth, altitude: hor.altitude }
}

function searchAlt(body: A.Body, p: GeoPoint, dir: 1 | -1, start: Date, altitude: number): Date | null {
  const t = A.SearchAltitude(body, observer(p), dir, start, 1, altitude)
  return t ? t.date : null
}

function searchRiseSet(body: A.Body, p: GeoPoint, dir: 1 | -1, start: Date): Date | null {
  const t = A.SearchRiseSet(body, observer(p), dir, start, 1)
  return t ? t.date : null
}

/**
 * 峰顶首照 / 末照：在主峰坐标与海拔处，太阳中心高度到达阈值的时刻。
 * 返回北京时间该日内的清晨（上升穿过）与傍晚（下降穿过）时刻。
 */
export function peakLightTimes(peak: GeoPoint, dateStr: string, altitudeDeg: number) {
  const start = beijingMidnight(dateStr)
  const first = searchAlt(A.Body.Sun, peak, 1, start, altitudeDeg)
  const last = searchAlt(A.Body.Sun, peak, -1, start, altitudeDeg)
  const end = start.getTime() + 86400e3
  return {
    first: first && first.getTime() < end ? first : null,
    last: last && last.getTime() < end ? last : null,
  }
}

export interface DayAstro {
  date: string
  sunrise: Date | null
  sunset: Date | null
  sunriseAz: number | null
  sunsetAz: number | null
  civilDawn: Date | null
  civilDusk: Date | null
  astroDawn: Date | null
  astroDusk: Date | null
  peakFirstLight: Date | null
  peakLastLight: Date | null
  moonrise: Date | null
  moonset: Date | null
  moonPhaseDeg: number
  moonIllum: number
  moonPhaseName: string
}

export function moonPhaseName(deg: number): string {
  const names = ['新月', '娥眉月', '上弦月', '盈凸月', '满月', '亏凸月', '下弦月', '残月']
  return names[Math.round(deg / 45) % 8]
}

export function dayAstro(site: GeoPoint, peak: GeoPoint, dateStr: string, peakAlt: number): DayAstro {
  const start = beijingMidnight(dateStr)
  const end = start.getTime() + 86400e3
  const within = (d: Date | null) => (d && d.getTime() < end ? d : null)
  const sunrise = within(searchRiseSet(A.Body.Sun, site, 1, start))
  const sunset = within(searchRiseSet(A.Body.Sun, site, -1, start))
  const pl = peakLightTimes(peak, dateStr, peakAlt)
  const noon = new Date(start.getTime() + 12 * 3600e3)
  const phase = A.MoonPhase(noon)
  return {
    date: dateStr,
    sunrise,
    sunset,
    sunriseAz: sunrise ? bodyPosition('sun', sunrise, site).azimuth : null,
    sunsetAz: sunset ? bodyPosition('sun', sunset, site).azimuth : null,
    civilDawn: within(searchAlt(A.Body.Sun, site, 1, start, -6)),
    civilDusk: within(searchAlt(A.Body.Sun, site, -1, start, -6)),
    astroDawn: within(searchAlt(A.Body.Sun, site, 1, start, -18)),
    astroDusk: within(searchAlt(A.Body.Sun, site, -1, start, -18)),
    peakFirstLight: pl.first,
    peakLastLight: pl.last,
    moonrise: within(searchRiseSet(A.Body.Moon, site, 1, start)),
    moonset: within(searchRiseSet(A.Body.Moon, site, -1, start)),
    moonPhaseDeg: phase,
    moonIllum: A.Illumination(A.Body.Moon, noon).phase_fraction,
    moonPhaseName: moonPhaseName(phase),
  }
}

export interface GoldenSession {
  kind: 'morning' | 'evening'
  time: Date
  sunAz: number
  /** 太阳方位与“机位→主峰”方位的夹角 */
  angle: number
  /** 顺光主场：太阳在机位身后（夹角大于阈值） */
  main: boolean
}

/** 某日的两个金山时刻（清晨首照、傍晚末照），并判定哪一端是顺光主场 */
export function goldenSessions(
  site: GeoPoint,
  peak: GeoPoint,
  dateStr: string,
  peakAlt: number,
  frontLitAngle: number,
): GoldenSession[] {
  const pl = peakLightTimes(peak, dateStr, peakAlt)
  const toPeak = bearing(site, peak)
  const out: GoldenSession[] = []
  for (const [kind, t] of [
    ['morning', pl.first],
    ['evening', pl.last],
  ] as const) {
    if (!t) continue
    const sunAz = bodyPosition('sun', t, peak).azimuth
    const angle = angleBetween(sunAz, toPeak)
    out.push({ kind, time: t, sunAz, angle, main: angle > frontLitAngle })
  }
  return out
}

export interface MoonAlignment {
  start: Date
  end: Date
  best: Date
  moonAz: number
  moonAlt: number
  illum: number
  phaseName: string
}

/**
 * “月亮与主峰同框”：月亮方位与主峰方位相差不超过 azTol，
 * 且月亮高度在主峰视高度以上、视高度 + altSpan 以内，太阳低于 sunMaxAlt（晨昏或夜间）。
 */
export function moonPeakAlignments(
  site: GeoPoint,
  peak: GeoPoint,
  startDate: string,
  days: number,
  opts = { azTol: 12, altSpan: 20, sunMaxAlt: 5, stepMin: 5 },
): MoonAlignment[] {
  const toPeak = bearing(site, peak)
  const dist = distanceKm(site, peak)
  const peakApparentAlt = Math.atan2((peak.elevation - site.elevation) / 1000, dist) / DEG
  const t0 = beijingMidnight(startDate).getTime()
  const out: MoonAlignment[] = []
  let cur: MoonAlignment | null = null
  let bestScore = Infinity
  for (let t = t0; t < t0 + days * 86400e3; t += opts.stepMin * 60e3) {
    const d = new Date(t)
    const m = bodyPosition('moon', d, site)
    const s = bodyPosition('sun', d, site)
    const ok =
      angleBetween(m.azimuth, toPeak) <= opts.azTol &&
      m.altitude >= peakApparentAlt &&
      m.altitude <= peakApparentAlt + opts.altSpan &&
      s.altitude <= opts.sunMaxAlt
    if (ok) {
      const score = angleBetween(m.azimuth, toPeak) + Math.abs(m.altitude - peakApparentAlt - 3)
      if (!cur) {
        const ph = A.MoonPhase(d)
        cur = {
          start: d,
          end: d,
          best: d,
          moonAz: m.azimuth,
          moonAlt: m.altitude,
          illum: A.Illumination(A.Body.Moon, d).phase_fraction,
          phaseName: moonPhaseName(ph),
        }
        bestScore = Infinity
      }
      cur.end = d
      if (score < bestScore) {
        bestScore = score
        cur.best = d
        cur.moonAz = m.azimuth
        cur.moonAlt = m.altitude
      }
    } else if (cur) {
      out.push(cur)
      cur = null
    }
  }
  if (cur) out.push(cur)
  return out
}

/** 峰顶相对机位的视高度角（度） */
export function peakApparentAltitude(site: GeoPoint, peak: GeoPoint): number {
  return Math.atan2((peak.elevation - site.elevation) / 1000, distanceKm(site, peak)) / DEG
}
