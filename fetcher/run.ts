// 每小时运行一次：拉取 Open-Meteo → 计算金山指数 → 输出 public/data/*.json
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import sitesCfg from '../config/sites.json' with { type: 'json' }
import params from '../config/index-params.json' with { type: 'json' }
import { fetchDeterministic, fetchLightPath, fetchEnsemble, fetchCurrent } from './fetch.ts'
import { goldenWindows, lightPathPoint, beijingDateStr } from './astro.ts'
import { scoreWindow, toMs, type DetModelSeries, type EnsMember, type PathSeries } from './score.ts'
import { writeJsonAtomic, readJson } from './write.ts'
import { bearing, distanceKm } from '../web/src/lib/astro.ts'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const DATA_DIR = process.env.GP_DATA_DIR ?? join(ROOT, 'public', 'data')
const CACHE_DIR = process.env.GP_CACHE_DIR ?? join(ROOT, 'fetcher', '.cache')

const log = (...a: unknown[]) => console.log(new Date().toISOString(), ...a)
const errMsg = (e: unknown) => (e instanceof Error ? e.message : String(e))
const ints = (a: (number | null)[] | undefined) => (a ?? []).map((v) => (v == null ? null : Math.round(v)))
const dec1 = (a: (number | null)[] | undefined) => (a ?? []).map((v) => (v == null ? null : Math.round(v * 10) / 10))

interface ModelStatus {
  id: string
  name: string
  kind: 'deterministic' | 'ensemble' | 'current' | 'light_path'
  ok: boolean
  error?: string
  members?: number
  note?: string
}

async function main() {
  const now = new Date()
  const today = beijingDateStr(now)
  const sites = sitesCfg.sites
  const peakOf = (id: string) => sitesCfg.peaks.find((p) => p.id === id)!
  const queryPts = sites.map((s) => ({ lat: s.query.lat, lon: s.query.lon, elevation: s.elevation }))
  const status: ModelStatus[] = []
  const notes: string[] = []

  // 1. 确定性模型：每个模型单独请求，互不影响
  const det: Record<string, any[]> = {}
  await Promise.all(
    params.models.deterministic.map(async (m) => {
      try {
        det[m.id] = await fetchDeterministic(m.id, queryPts)
        status.push({ id: m.id, name: m.name, kind: 'deterministic', ok: true })
      } catch (e) {
        status.push({ id: m.id, name: m.name, kind: 'deterministic', ok: false, error: errMsg(e) })
        log('模型失败', m.id, errMsg(e))
      }
    }),
  )
  const okDet = params.models.deterministic.filter((m) => det[m.id])
  if (!okDet.length) {
    log('所有确定性模型均失败，保留上一版 JSON')
    const prev = (await readJson<any>(join(DATA_DIR, 'meta.json'))) ?? {}
    await writeJsonAtomic(join(DATA_DIR, 'meta.json'), {
      ...prev,
      last_attempt_at: now.toISOString(),
      last_error: '所有确定性模型均拉取失败',
    })
    process.exitCode = 1
    return
  }
  const primaryId = det[params.models.primary] ? params.models.primary : okDet[0].id

  // 2. 金山窗口与光路检查点（每个机位清晨、傍晚各一个点，用第 1 天的太阳方位）
  const windows = sites.map((s) => goldenWindows({ ...s }, peakOf(s.peak), today, params))
  const pathKeys: { site: number; kind: 'morning' | 'evening' }[] = []
  const pathPts: { lat: number; lon: number }[] = []
  windows.forEach((ws, i) => {
    for (const kind of ['morning', 'evening'] as const) {
      const w = ws.find((x) => x.kind === kind)
      if (!w) continue
      pathKeys.push({ site: i, kind })
      pathPts.push(lightPathPoint(sites[i].query, w.sunAz, params.light_path.distance_km))
    }
  })
  let pathData: any[] | null = null
  try {
    pathData = await fetchLightPath(primaryId, pathPts)
    status.push({ id: 'light_path', name: '光路检查点', kind: 'light_path', ok: true })
  } catch (e) {
    status.push({ id: 'light_path', name: '光路检查点', kind: 'light_path', ok: false, error: errMsg(e) })
  }

  // 3. 集合预报：每 3 小时刷新一次，其余时间用缓存
  const ensCachePath = join(CACHE_DIR, 'ensemble.json')
  let ensCache = await readJson<{ fetched_at: string; models: Record<string, any[]>; status: ModelStatus[] }>(ensCachePath)
  const ensAgeH = ensCache ? (now.getTime() - Date.parse(ensCache.fetched_at)) / 3600e3 : Infinity
  if (ensAgeH >= params.models.ensemble_refresh_hours - 0.1 || process.env.GP_FORCE_ENSEMBLE) {
    const models: Record<string, any[]> = {}
    const st: ModelStatus[] = []
    for (const m of params.models.ensemble) {
      try {
        models[m.id] = await fetchEnsemble(m.id, queryPts)
        st.push({ id: m.id, name: m.name, kind: 'ensemble', ok: true })
      } catch (e) {
        st.push({ id: m.id, name: m.name, kind: 'ensemble', ok: false, error: errMsg(e) })
        log('集合失败', m.id, errMsg(e))
      }
    }
    if (Object.keys(models).length) {
      ensCache = { fetched_at: now.toISOString(), models, status: st }
      await writeJsonAtomic(ensCachePath, ensCache)
    } else if (ensCache) {
      notes.push('本轮集合预报拉取失败，沿用上一次缓存')
    } else {
      ensCache = { fetched_at: now.toISOString(), models: {}, status: st }
    }
  }

  // 4. 机位实况（实景天气特效用）
  let current: any[] | null = null
  try {
    current = await fetchCurrent(sites.map((s) => ({ lat: s.lat, lon: s.lon, elevation: s.elevation })))
    status.push({ id: 'current', name: '机位实况', kind: 'current', ok: true })
  } catch (e) {
    status.push({ id: 'current', name: '机位实况', kind: 'current', ok: false, error: errMsg(e) })
  }

  // 解析集合成员
  const ensStatus: ModelStatus[] = (ensCache?.status ?? []).map((s) => ({ ...s }))
  const ensMembersFor = (siteIdx: number): EnsMember[] => {
    const out: EnsMember[] = []
    for (const m of params.models.ensemble) {
      const loc = ensCache?.models[m.id]?.[siteIdx]
      if (!loc) continue
      const h = loc.hourly
      // 单模型请求时键名不带模型后缀（cloud_cover_member01），多模型时带（cloud_cover_member01_ecmwf_ifs025_ensemble）
      const suffix = Object.keys(h).some((k) => k.endsWith(`_${m.key_suffix}`)) ? m.key_suffix : ''
      const key = (v: string, mem: string) => [v, mem, suffix].filter(Boolean).join('_')
      const members = ['', ...Object.keys(h).map((k) => /^cloud_cover_(member\d+)/.exec(k)?.[1]).filter((x): x is string => !!x)]
      for (const mk of new Set(members)) {
        if (!h[key('cloud_cover', mk)]) continue
        const mid = h[key('cloud_cover_mid', mk)] as (number | null)[] | undefined
        const hasMid = !!mid && mid.some((v) => v != null)
        out.push({
          model: m.id,
          hasMid,
          time: h.time,
          mid: mid ?? [],
          low: h[key('cloud_cover_low', mk)] ?? [],
          total: h[key('cloud_cover', mk)] ?? [],
          precip: h[key('precipitation', mk)] ?? [],
        })
      }
    }
    return out
  }

  // 5. 逐机位计算并输出
  const generatedAt = now.toISOString()
  const modelsOk = status.filter((s) => s.ok && s.kind === 'deterministic').map((s) => s.id)
  const summary: any[] = []
  for (let i = 0; i < sites.length; i++) {
    const s = sites[i]
    const peak = peakOf(s.peak)
    const detSeries: DetModelSeries[] = okDet.map((m) => {
      const h = det[m.id][i].hourly
      return {
        id: m.id,
        time: h.time,
        low: h.cloud_cover_low,
        mid: h.cloud_cover_mid,
        high: h.cloud_cover_high,
        precip: h.precipitation,
      }
    })
    const ens = ensMembersFor(i)
    const climate = await readJson<any>(join(DATA_DIR, 'climate', `${s.id}.json`))
    const sessions = windows[i].map((w) => {
      const pk = pathKeys.findIndex((k) => k.site === i && k.kind === w.kind)
      const ph = pk >= 0 && pathData ? pathData[pk].hourly : null
      const path: PathSeries | null = ph ? { time: ph.time, mid: ph.cloud_cover_mid, high: ph.cloud_cover_high } : null
      return scoreWindow(w, detSeries, ens, path, params, climateNormal(climate, w.time))
    })

    const ph = det[primaryId][i].hourly
    const hourly = {
      time: ph.time as string[],
      primary_model: primaryId,
      cloud: ints(ph.cloud_cover),
      low: params.low_cloud_excluded_models.includes(primaryId) ? null : ints(ph.cloud_cover_low),
      mid: ints(ph.cloud_cover_mid),
      high: ints(ph.cloud_cover_high),
      precip: dec1(ph.precipitation),
      snowfall: dec1(ph.snowfall),
      temp: dec1(ph.temperature_2m),
      rh: ints(ph.relative_humidity_2m),
      wind: dec1(ph.wind_speed_10m),
      wind_400hpa: dec1(ph.wind_speed_400hPa),
      weather_code: ph.weather_code,
      models_mid: Object.fromEntries(okDet.map((m) => [m.id, ints(det[m.id][i].hourly.cloud_cover_mid)])),
      models_high: Object.fromEntries(okDet.map((m) => [m.id, ints(det[m.id][i].hourly.cloud_cover_high)])),
    }

    const cur = current?.[i]?.current ?? null
    const out = {
      generated_at: generatedAt,
      models_ok: modelsOk,
      models_failed: status.filter((x) => !x.ok).map((x) => x.id),
      ensemble_fetched_at: ensCache?.fetched_at ?? null,
      site: {
        id: s.id,
        name: s.name,
        lat: s.lat,
        lon: s.lon,
        elevation: s.elevation,
        query: s.query,
        peak_bearing: Math.round(bearing(s, peak) * 10) / 10,
        peak_distance_km: Math.round(distanceKm(s, peak) * 10) / 10,
      },
      peak: { id: peak.id, name: peak.name, lat: peak.lat, lon: peak.lon, elevation: peak.elevation },
      current: cur
        ? {
            time: `${cur.time}:00+08:00`,
            temp: cur.temperature_2m,
            rh: cur.relative_humidity_2m,
            cloud: cur.cloud_cover,
            low: cur.cloud_cover_low,
            mid: cur.cloud_cover_mid,
            high: cur.cloud_cover_high,
            precip: cur.precipitation,
            rain: cur.rain,
            snowfall: cur.snowfall,
            weather_code: cur.weather_code,
            wind: cur.wind_speed_10m,
            is_day: cur.is_day,
            visibility: cur.visibility,
          }
        : null,
      sessions,
      hourly,
    }
    await writeJsonAtomic(join(DATA_DIR, 'forecast', `${s.id}.json`), out)
    const main = sessions.filter((x) => x.main)
    summary.push({ id: s.id, name: s.name, main: main.map((x) => `${x.date.slice(5)} ${x.index}`).join(' ') })

    // 只记录一次集合缺分层云的情况
    for (const m of params.models.ensemble) {
      const mem = ens.filter((e) => e.model === m.id)
      const st = ensStatus.find((x) => x.id === m.id)
      if (st && mem.length) {
        st.members = mem.length
        if (!mem.some((e) => e.hasMid)) st.note = '该集合不返回中云/低云，按文档改用总云量判定露峰'
      }
    }
  }

  const prevMeta = await readJson<any>(join(DATA_DIR, 'meta.json'))
  await writeJsonAtomic(join(DATA_DIR, 'meta.json'), {
    generated_at: generatedAt,
    last_attempt_at: generatedAt,
    last_success_at: generatedAt,
    primary_model: primaryId,
    ensemble_fetched_at: ensCache?.fetched_at ?? null,
    models: [...status, ...ensStatus],
    notes: [
      ...notes,
      'GFS 低云在 3,000 m 以上高原几乎恒为 0，指数只用其中、高云',
      'CMA GRAPES 经 Open-Meteo 只有 2 天，暂未启用',
      ...ensStatus.filter((s) => s.note).map((s) => `${s.name}：${s.note}`),
    ],
    sites: sites.map((s) => s.id),
    first_run_at: prevMeta?.first_run_at ?? generatedAt,
  })
  console.table(summary)
  log(`完成：确定性 ${modelsOk.length}/${params.models.deterministic.length}，主模型 ${primaryId}`)
}

/** 该机位同月、同时段的常年露峰概率（来自 ERA5 预计算） */
function climateNormal(climate: any, t: Date): number | null {
  if (!climate?.months) return null
  const bj = new Date(t.getTime() + 8 * 3600e3)
  const month = climate.months[bj.getUTCMonth()]
  if (!month?.slots?.length) return null
  const hour = bj.getUTCHours() + bj.getUTCMinutes() / 60
  let best = month.slots[0]
  for (const s of month.slots) if (Math.abs(s.hour - hour) < Math.abs(best.hour - hour)) best = s
  return best.exposed ?? null
}

void toMs
main().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
