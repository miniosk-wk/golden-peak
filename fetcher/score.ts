// 金山指数：只从 config/index-params.json 读阈值与权重。
import type { Params } from './types.ts'
import type { GoldenWindow } from './astro.ts'

export const toMs = (t: string) => Date.parse(`${t}:00+08:00`)

export function toBeijingIso(d: Date): string {
  const t = new Date(d.getTime() + 8 * 3600e3)
  return t.toISOString().slice(0, 19) + '+08:00'
}

/** 把逐小时序列线性插值到任意时刻 */
export function interp(times: string[], arr: (number | null)[] | undefined, at: Date): number | null {
  if (!arr || !times.length) return null
  const t0 = toMs(times[0])
  const x = (at.getTime() - t0) / 3600e3
  if (x < 0 || x > times.length - 1) return null
  const i = Math.floor(x)
  const f = x - i
  const a = arr[i]
  const b = arr[Math.min(i + 1, arr.length - 1)]
  if (a == null && b == null) return null
  if (a == null) return b
  if (b == null) return a
  return a + (b - a) * f
}

/** 窗口内降水：Open-Meteo 的 precipitation 是“前 1 小时累计”，按与窗口重叠的比例累加 */
export function windowPrecip(times: string[], arr: (number | null)[] | undefined, start: Date, end: Date): number | null {
  if (!arr || !times.length) return null
  let sum = 0
  let seen = false
  for (let k = 0; k < times.length; k++) {
    const hEnd = toMs(times[k])
    const hStart = hEnd - 3600e3
    const ov = Math.min(hEnd, end.getTime()) - Math.max(hStart, start.getTime())
    if (ov <= 0) continue
    const v = arr[k]
    if (v == null) continue
    seen = true
    sum += v * (ov / 3600e3)
  }
  return seen ? sum : null
}

export interface MemberValues {
  L: number | null
  M: number | null
  H: number | null
  P: number | null
}

export interface DetModelSeries {
  id: string
  time: string[]
  low: (number | null)[]
  mid: (number | null)[]
  high: (number | null)[]
  precip: (number | null)[]
}

export interface EnsMember {
  model: string
  hasMid: boolean
  time: string[]
  mid: (number | null)[]
  low: (number | null)[]
  total: (number | null)[]
  precip: (number | null)[]
}

export interface PathSeries {
  time: string[]
  mid: (number | null)[]
  high: (number | null)[]
}

export function detWeight(params: Params, dayIndex: number): number {
  const r = params.det_weight_by_lead_day.find((x) => dayIndex >= x.from && dayIndex <= x.to)
  return r ? r.w : params.det_weight_by_lead_day[params.det_weight_by_lead_day.length - 1].w
}

export function indexFor(params: Params, p: number) {
  const bin = params.index_bins.find((b) => p >= b.min) ?? params.index_bins[params.index_bins.length - 1]
  return { index: bin.index, label: bin.label }
}

const median = (xs: number[]) => {
  if (!xs.length) return null
  const s = [...xs].sort((a, b) => a - b)
  const m = s.length >> 1
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2
}
const sd = (xs: number[]) => {
  if (xs.length < 2) return 0
  const mu = xs.reduce((a, b) => a + b, 0) / xs.length
  return Math.sqrt(xs.reduce((a, b) => a + (b - mu) ** 2, 0) / xs.length)
}
const r0 = (x: number | null) => (x == null ? null : Math.round(x))
const r2 = (x: number | null) => (x == null ? null : Math.round(x * 100) / 100)

export function scoreWindow(
  w: GoldenWindow,
  det: DetModelSeries[],
  ens: EnsMember[],
  path: PathSeries | null,
  params: Params,
  climateNormal: number | null,
) {
  const isClear = (M: number | null, P: number | null) =>
    M != null && M <= params.mid_cloud_max && (P ?? 0) < params.precip_max_mm

  // 确定性模型
  const detVals: Record<string, MemberValues & { clear: boolean }> = {}
  const mids: number[] = []
  const lows: number[] = []
  const highs: number[] = []
  const precs: number[] = []
  let nDet = 0
  let nDetClear = 0
  let panoramaN = 0
  let panoramaHit = 0
  let seaN = 0
  let seaHit = 0
  for (const m of det) {
    const lowExcluded = params.low_cloud_excluded_models.includes(m.id)
    const L = lowExcluded ? null : interp(m.time, m.low, w.time)
    const M = interp(m.time, m.mid, w.time)
    const H = interp(m.time, m.high, w.time)
    const P = windowPrecip(m.time, m.precip, w.start, w.end)
    if (M == null) continue
    const clear = isClear(M, P)
    detVals[m.id] = { L: r0(L), M: r0(M), H: r0(H), P: r2(P), clear }
    nDet++
    if (clear) nDetClear++
    mids.push(M)
    if (H != null) highs.push(H)
    if (P != null) precs.push(P)
    if (L != null) {
      lows.push(L)
      panoramaN++
      seaN++
      if (1 - (1 - L / 100) * (1 - M / 100) <= params.panorama_clear_max / 100) panoramaHit++
      if (M <= params.mid_cloud_max && L > params.cloud_sea_low_min) seaHit++
    }
  }

  // 集合成员
  const ensBy: Record<string, { n: number; clear: number; usedTotalCloud: boolean }> = {}
  let nEns = 0
  let nEnsClear = 0
  for (const e of ens) {
    const P = windowPrecip(e.time, e.precip, w.start, w.end)
    let clear: boolean
    if (e.hasMid) {
      const M = interp(e.time, e.mid, w.time)
      if (M == null) continue
      clear = isClear(M, P)
    } else {
      // 该集合没有分层云：退而用总云量判定（更严格）
      const T = interp(e.time, e.total, w.time)
      if (T == null) continue
      clear = T <= params.ens_total_cloud_max_when_no_mid && (P ?? 0) < params.precip_max_mm
    }
    const b = (ensBy[e.model] ??= { n: 0, clear: 0, usedTotalCloud: !e.hasMid })
    b.n++
    nEns++
    if (clear) {
      b.clear++
      nEnsClear++
    }
  }

  const detRatio = nDet ? nDetClear / nDet : null
  const ensRatio = nEns ? nEnsClear / nEns : null
  const wd = detWeight(params, w.dayIndex)
  let p: number
  if (detRatio != null && ensRatio != null) p = wd * detRatio + (1 - wd) * ensRatio
  else p = detRatio ?? ensRatio ?? 0

  // 光路修正
  let pathInfo: { M: number | null; H: number | null; blocked: boolean } | null = null
  if (path) {
    const pM = interp(path.time, path.mid, w.time)
    const pH = interp(path.time, path.high, w.time)
    const blocked = (pM ?? 0) > params.light_path.cloud_max || (pH ?? 0) > params.light_path.cloud_max
    pathInfo = { M: r0(pM), H: r0(pH), blocked }
    if (blocked) p *= params.light_path.penalty
  }

  const { index, label } = indexFor(params, p)
  const spread = sd(mids)
  const tags: string[] = []
  if (nDet >= 2) tags.push(spread > params.model_spread_sd ? '模型分歧大' : '模型一致')
  if (w.dayIndex >= params.trend_only_from_day) tags.push('仅供趋势参考')

  const Mmed = median(mids)
  const Lmed = median(lows)
  const Hmed = median(highs)
  const Pmed = median(precs)
  const dirWord = w.kind === 'morning' ? '日出方向' : '日落方向'
  let reason: string
  if (Mmed == null) reason = '暂无可用模型数据'
  else if ((Pmed ?? 0) >= params.precip_max_mm) reason = `窗口内降水 ${Pmed!.toFixed(1)} mm，峰顶难见`
  else if (Mmed > 70) reason = `中层云 ${Math.round(Mmed)}%，峰顶被遮`
  else if (Mmed > params.mid_cloud_max) reason = `中层云 ${Math.round(Mmed)}%，峰顶时隐时现`
  else if (pathInfo?.blocked) reason = `中层云仅 ${Math.round(Mmed)}%，但${dirWord}有云`
  else if (Lmed != null && Lmed > params.cloud_sea_low_min) reason = `中层云 ${Math.round(Mmed)}%，低云 ${Math.round(Lmed)}%，或有云海托峰`
  else if (Hmed != null && Hmed > 70) reason = `中层云少，但高云 ${Math.round(Hmed)}%，金光可能偏淡`
  else reason = `中层云仅 ${Math.round(Mmed)}%，峰顶大概率露出`
  if (pathInfo?.blocked && !reason.includes(dirWord)) reason += `；${dirWord}有云`

  return {
    date: w.date,
    day_index: w.dayIndex,
    kind: w.kind,
    main: w.main,
    time: toBeijingIso(w.time),
    window_start: toBeijingIso(w.start),
    window_end: toBeijingIso(w.end),
    sun_az: Math.round(w.sunAz * 10) / 10,
    angle: Math.round(w.angle),
    p: Math.round(p * 1000) / 1000,
    index,
    label,
    reason,
    tags,
    climate_normal: climateNormal,
    det: detVals,
    det_ratio: detRatio == null ? null : Math.round(detRatio * 1000) / 1000,
    det_n: nDet,
    det_weight: wd,
    ens_ratio: ensRatio == null ? null : Math.round(ensRatio * 1000) / 1000,
    ens_n: nEns,
    ens_by_model: ensBy,
    spread_sd: Math.round(spread),
    panorama_prob: panoramaN ? Math.round((panoramaHit / panoramaN) * 100) / 100 : null,
    cloud_sea_prob: seaN ? Math.round((seaHit / seaN) * 100) / 100 : null,
    light_path: pathInfo,
  }
}

export type ScoredSession = ReturnType<typeof scoreWindow>
