// 金山时刻：复用前端的天文模块，保证两端算法一致。
import { goldenSessions, beijingDateStr, addDays, destination, type GeoPoint } from '../web/src/lib/astro.ts'
import type { Params } from './types.ts'

export interface GoldenWindow {
  date: string
  dayIndex: number // 1 = 今天
  kind: 'morning' | 'evening'
  main: boolean
  time: Date
  start: Date
  end: Date
  sunAz: number
  angle: number
}

export function goldenWindows(site: GeoPoint & { peak_light_altitude: number }, peak: GeoPoint, today: string, params: Params) {
  const out: GoldenWindow[] = []
  const half = params.window_minutes * 60e3
  for (let i = 0; i < 7; i++) {
    const date = addDays(today, i)
    for (const g of goldenSessions(site, peak, date, site.peak_light_altitude, params.front_lit_angle_deg)) {
      out.push({
        date,
        dayIndex: i + 1,
        kind: g.kind,
        main: g.main,
        time: g.time,
        start: new Date(g.time.getTime() - half),
        end: new Date(g.time.getTime() + half),
        sunAz: g.sunAz,
        angle: g.angle,
      })
    }
  }
  return out
}

/** 光路检查点：从查询点沿太阳方位走 distance_km */
export function lightPathPoint(query: { lat: number; lon: number }, sunAz: number, km: number) {
  return destination(query, sunAz, km)
}

export { beijingDateStr }
