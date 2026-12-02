import { useMemo } from 'react'
import WeatherScene from '../components/WeatherScene'
import { Back, IndexBadge, WeatherIcon } from '../components/Icon'
import { forecastPath, nextSession, peakById, siteById, useJson, useNow } from '../lib/data'
import type { Forecast } from '../lib/types'
import { ago, countdown, fmtTime, sessionWord } from '../lib/format'
import { sceneFor } from '../lib/weather'
import { href } from '../lib/router'
import ForecastTab from './ForecastTab'
import ClimateTab from './ClimateTab'
import AstroTab from './AstroTab'

const TABS = [
  { id: 'forecast', label: '7 天预报' },
  { id: 'climate', label: '气候' },
  { id: 'astro', label: '天文' },
]

export default function SitePage({ id, tab = 'forecast', query }: { id: string; tab?: string; query: URLSearchParams }) {
  const site = siteById(id)
  const f = useJson<Forecast>(site ? forecastPath(site.id) : null)
  const now = useNow()
  const fx = query.get('fx')
  const tod = query.get('tod')
  const scene = useMemo(() => (f.data ? sceneFor(f.data, now, { fx, tod }) : null), [f.data, now, fx, tod])
  if (!site) return <p className="p-6 text-sm">没有这个机位。<a className="text-gold" href="#/">返回首页</a></p>
  const peak = peakById(site.peak)
  const next = f.data ? nextSession(f.data, now) : null
  const qs = fx || tod ? `?${query.toString()}` : ''

  return (
    <div className="safe-bottom pb-8">
      {scene ? (
        <WeatherScene site={site} scene={scene} className="h-[min(62dvh,500px)] min-h-[380px]">
          <div className="safe-top flex h-full flex-col px-4 pb-4">
            <div className="flex items-center justify-between">
              <a href={`#/${qs}`} className="glass -ml-1 flex h-9 w-9 items-center justify-center rounded-full" aria-label="返回">
                <Back />
              </a>
              <span className="glass rounded-full px-2.5 py-1 text-[11px] text-white/80">
                {scene.source === '预览' ? '特效预览' : `${scene.source} · ${scene.time ? fmtTime(scene.time) : ''}`}
              </span>
            </div>
            <div className="mt-auto">
              <div className="text-sm text-white/75">{peak.name} · {peak.elevation.toLocaleString()} m</div>
              <h1 className="text-[28px] font-semibold leading-tight drop-shadow">{site.name}</h1>
              <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                <span className="flex items-center gap-1.5">
                  <WeatherIcon kind={scene.kind} tod={scene.tod} size={20} />
                  {scene.label}
                </span>
                {scene.temp != null && <span className="tnum text-lg">{Math.round(scene.temp)}°C</span>}
                <span className="tnum text-white/70">云 {Math.round(scene.cloud)}% · 中云 {Math.round(scene.mid)}% · 风 {Math.round(scene.wind)} km/h</span>
              </div>
              {next && (
                <div className="glass mt-3 flex items-center justify-between rounded-2xl px-3.5 py-2.5">
                  <div>
                    <div className="text-[11px] text-white/70">下一次金山 · {next.main ? '顺光主场' : '次场'}</div>
                    <div className="tnum text-xl font-semibold">{sessionWord(next.kind, next.date, now)} {fmtTime(next.time)}</div>
                    <div className="tnum text-xs text-gold2/90">还有 {countdown(next.window_start, now)} · {next.reason}</div>
                  </div>
                  <IndexBadge index={next.index} size="lg" />
                </div>
              )}
            </div>
          </div>
        </WeatherScene>
      ) : (
        <div className="flex h-[380px] items-center justify-center bg-panel text-sm text-mute">{f.error ? '数据读取失败' : '加载中…'}</div>
      )}

      <nav className="sticky top-0 z-20 flex gap-1 border-b border-line bg-ink/90 px-3 pt-2 backdrop-blur">
        {TABS.map((t) => (
          <a
            key={t.id}
            href={href('site', site.id, t.id) + qs}
            className={`px-3 pb-2 pt-1 text-sm ${tab === t.id ? 'border-b-2 border-gold font-medium text-white' : 'text-mute'}`}
          >
            {t.label}
          </a>
        ))}
      </nav>
      {f.data && (
        <p className="px-4 pt-2 text-[11px] text-mute">
          数据更新于 {ago(f.data.generated_at, now)}
          {f.fromCache && ' · 离线，显示上次缓存'}
          {f.data.models_failed.length > 0 && ` · 本轮缺少：${f.data.models_failed.join('、')}`}
        </p>
      )}
      <main className="px-4 pt-3">
        {tab === 'climate' ? (
          <ClimateTab site={site} />
        ) : tab === 'astro' ? (
          <AstroTab site={site} />
        ) : f.data ? (
          <ForecastTab f={f.data} now={now} />
        ) : null}
      </main>
    </div>
  )
}
