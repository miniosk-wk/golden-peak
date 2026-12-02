// 调用 Open-Meteo，失败重试 3 次（指数退避）。
const UA = 'golden-peak-fetcher/0.1 (non-commercial)'

export async function getJson<T = any>(url: string, retries = 3, timeoutMs = 45_000): Promise<T> {
  let lastErr: unknown
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const ctrl = new AbortController()
      const timer = setTimeout(() => ctrl.abort(), timeoutMs)
      const res = await fetch(url, { headers: { 'User-Agent': UA }, signal: ctrl.signal })
      clearTimeout(timer)
      const body = await res.json()
      if (!res.ok || body?.error) throw new Error(`HTTP ${res.status}: ${body?.reason ?? 'unknown'}`)
      return body as T
    } catch (e) {
      lastErr = e
      if (attempt < retries) await new Promise((r) => setTimeout(r, 1500 * 2 ** attempt))
    }
  }
  throw lastErr
}

export function buildUrl(base: string, params: Record<string, string | number | (string | number)[]>) {
  const u = new URL(base)
  for (const [k, v] of Object.entries(params)) u.searchParams.set(k, Array.isArray(v) ? v.join(',') : String(v))
  return u.toString()
}

/** Open-Meteo 多坐标请求返回数组，单坐标返回对象，这里统一成数组 */
export const asArray = <T>(x: T | T[]): T[] => (Array.isArray(x) ? x : [x])

export const DET_HOURLY = [
  'cloud_cover',
  'cloud_cover_low',
  'cloud_cover_mid',
  'cloud_cover_high',
  'precipitation',
  'snowfall',
  'temperature_2m',
  'relative_humidity_2m',
  'wind_speed_10m',
  'wind_speed_400hPa',
  'weather_code',
] as const

export const CURRENT_VARS = [
  'temperature_2m',
  'relative_humidity_2m',
  'cloud_cover',
  'cloud_cover_low',
  'cloud_cover_mid',
  'cloud_cover_high',
  'precipitation',
  'rain',
  'snowfall',
  'weather_code',
  'wind_speed_10m',
  'is_day',
  'visibility',
] as const

const FORECAST = 'https://api.open-meteo.com/v1/forecast'
const ENSEMBLE = 'https://ensemble-api.open-meteo.com/v1/ensemble'

export interface Pt {
  lat: number
  lon: number
  elevation?: number
}

/** 单个确定性模型，多个查询点一次请求 */
export function fetchDeterministic(model: string, pts: Pt[]) {
  return getJson<any>(
    buildUrl(FORECAST, {
      latitude: pts.map((p) => p.lat),
      longitude: pts.map((p) => p.lon),
      elevation: pts.map((p) => p.elevation ?? 'nan'),
      models: model,
      hourly: [...DET_HOURLY],
      forecast_days: 7,
      timezone: 'Asia/Shanghai',
    }),
  ).then(asArray)
}

/** 光路检查点：只要中、高云 */
export function fetchLightPath(model: string, pts: Pt[]) {
  return getJson<any>(
    buildUrl(FORECAST, {
      latitude: pts.map((p) => p.lat),
      longitude: pts.map((p) => p.lon),
      models: model,
      hourly: ['cloud_cover_mid', 'cloud_cover_high'],
      forecast_days: 7,
      timezone: 'Asia/Shanghai',
    }),
  ).then(asArray)
}

/** 机位当前实况（用于实景天气特效） */
export function fetchCurrent(pts: Pt[]) {
  return getJson<any>(
    buildUrl(FORECAST, {
      latitude: pts.map((p) => p.lat),
      longitude: pts.map((p) => p.lon),
      elevation: pts.map((p) => p.elevation ?? 'nan'),
      current: [...CURRENT_VARS],
      timezone: 'Asia/Shanghai',
    }),
  ).then(asArray)
}

export function fetchEnsemble(model: string, pts: Pt[]) {
  return getJson<any>(
    buildUrl(ENSEMBLE, {
      latitude: pts.map((p) => p.lat),
      longitude: pts.map((p) => p.lon),
      models: model,
      hourly: ['cloud_cover', 'cloud_cover_mid', 'cloud_cover_low', 'precipitation'],
      forecast_days: 7,
      timezone: 'Asia/Shanghai',
    }),
    3,
    90_000,
  ).then(asArray)
}
