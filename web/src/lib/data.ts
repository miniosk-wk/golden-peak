import { useEffect, useState } from 'react'
import sitesCfg from '../../../config/sites.json'
import type { Climate, Forecast, Meta } from './types'

export type SiteCfg = (typeof sitesCfg.sites)[number]
export type PeakCfg = (typeof sitesCfg.peaks)[number]
export const SITES = sitesCfg.sites
export const PEAKS = sitesCfg.peaks
export const STATIONS = sitesCfg.climate_stations as Record<
  string,
  { name: string; elevation: number; monthly_tmin: (number | null)[]; monthly_tmax: (number | null)[] }
>
export const siteById = (id: string) => SITES.find((s) => s.id === id)
export const peakById = (id: string) => PEAKS.find((p) => p.id === id)!
export const photoUrl = (s: SiteCfg) => `img/${s.photo.file}`

export interface Loaded<T> {
  data: T | null
  /** 网络失败、用的是本机缓存 */
  fromCache: boolean
  error: string | null
  loading: boolean
}

const memo = new Map<string, Promise<{ data: any; fromCache: boolean }>>()
const LS_PREFIX = 'gp:'

function lsGet(key: string) {
  try {
    const raw = localStorage.getItem(LS_PREFIX + key)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}
function lsSet(key: string, v: unknown) {
  try {
    localStorage.setItem(LS_PREFIX + key, JSON.stringify(v))
  } catch {
    /* 存储已满或被禁用时忽略 */
  }
}

/** 读取自有域名下的 JSON；失败时退回本机缓存（Service Worker 之外再加一层，兼容微信内置浏览器） */
export function loadJson<T>(path: string, force = false): Promise<{ data: T; fromCache: boolean }> {
  if (!force && memo.has(path)) return memo.get(path)!
  const p = (async () => {
    try {
      const ctrl = new AbortController()
      const timer = setTimeout(() => ctrl.abort(), 8000)
      const res = await fetch(path, { cache: 'no-cache', signal: ctrl.signal })
      clearTimeout(timer)
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const data = (await res.json()) as T
      lsSet(path, data)
      return { data, fromCache: false }
    } catch (e) {
      const cached = lsGet(path)
      if (cached) return { data: cached as T, fromCache: true }
      memo.delete(path)
      throw e
    }
  })()
  memo.set(path, p)
  return p
}

export function useJson<T>(path: string | null): Loaded<T> {
  const [st, setSt] = useState<Loaded<T>>({ data: null, fromCache: false, error: null, loading: !!path })
  useEffect(() => {
    if (!path) return
    let alive = true
    setSt((s) => ({ ...s, loading: true }))
    loadJson<T>(path)
      .then((r) => alive && setSt({ data: r.data, fromCache: r.fromCache, error: null, loading: false }))
      .catch((e) => alive && setSt({ data: null, fromCache: false, error: String(e?.message ?? e), loading: false }))
    return () => {
      alive = false
    }
  }, [path])
  return st
}

export const forecastPath = (id: string) => `data/forecast/${id}.json`
export const climatePath = (id: string) => `data/climate/${id}.json`
export const metaPath = 'data/meta.json'

export type { Forecast, Meta, Climate }

/** 每 30 秒刷新一次“现在”，用于倒计时与实时场景 */
export function useNow(intervalMs = 30_000) {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), intervalMs)
    return () => clearInterval(t)
  }, [intervalMs])
  return now
}

/** 下一次金山时刻：优先顺光主场；窗口未结束的都算 */
export function nextSession(f: Forecast, now = new Date(), mainOnly = true) {
  const list = f.sessions.filter((s) => (!mainOnly || s.main) && Date.parse(s.window_end) > now.getTime())
  return list[0] ?? null
}

/** 每天的主场（没有主场时取指数较高的一端） */
export function mainByDay(f: Forecast) {
  const days = new Map<string, Forecast['sessions']>()
  for (const s of f.sessions) days.set(s.date, [...(days.get(s.date) ?? []), s])
  return [...days.entries()].map(([date, ss]) => {
    const main = ss.find((x) => x.main) ?? [...ss].sort((a, b) => b.index - a.index)[0]
    return { date, main, others: ss.filter((x) => x !== main) }
  })
}
