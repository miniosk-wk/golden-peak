import { useMemo } from 'react'
import WeatherScene from '../components/WeatherScene'
import { IndexBadge, WeatherIcon } from '../components/Icon'
import { forecastPath, mainByDay, metaPath, nextSession, PEAKS, SITES, useJson, useNow, type SiteCfg } from '../lib/data'
import type { Forecast, Meta } from '../lib/types'
import { ago, countdown, fmtTime, INDEX_COLORS, relDay, sessionWord, weekday } from '../lib/format'
import { sceneFor } from '../lib/weather'
import { href } from '../lib/router'

export default function Home({ query }: { query: URLSearchParams }) {
  const meta = useJson<Meta>(metaPath)
  const now = useNow()
  return (
    <div className="safe-bottom pb-6">
      <header className="safe-top flex items-end justify-between px-4 pb-3">
        <div>
          <h1 className="text-[22px] font-semibold tracking-wide text-gold2">日照金山</h1>
          <p className="mt-0.5 text-xs text-mute">5 个观景台 · 未来 7 天 · 北京时间</p>
        </div>
        <a href={href('about')} className="rounded-full px-3 py-1.5 text-xs text-mute ring-1 ring-line">
          说明
        </a>
      </header>
      <DataStatus meta={meta.data} fromCache={meta.fromCache} error={meta.error} now={now} />
      {PEAKS.map((p) => (
        <section key={p.id} className="mt-4 px-4">
          <h2 className="mb-2 flex items-baseline gap-2 text-sm text-mute">
            <span className="text-base font-medium text-white">{p.name}</span>
            <span className="tnum">{p.elevation.toLocaleString()} m</span>
          </h2>
          <div className="space-y-3">
            {SITES.filter((s) => s.peak === p.id).map((s) => (
              <SiteCard key={s.id} site={s} now={now} query={query} />
            ))}
          </div>
        </section>
      ))}
    </div>
  )
}

function DataStatus({ meta, fromCache, error, now }: { meta: Meta | null; fromCache: boolean; error: string | null; now: Date }) {
  if (error && !meta) return <p className="mx-4 rounded-lg bg-red-500/10 px-3 py-2 text-xs text-red-300">数据读取失败，且本机没有缓存。请联网后重试。</p>
  if (!meta) return <p className="px-4 text-xs text-mute">读取数据…</p>
  const ageH = (now.getTime() - Date.parse(meta.last_success_at ?? meta.generated_at)) / 3600e3
  const failed = meta.models.filter((m) => !m.ok)
  return (
    <div className="flex flex-wrap items-center gap-1.5 px-4 text-xs">
      <span className={`chip ${ageH > 3 ? '!bg-amber-500/15 !text-amber-300' : ''}`}>
        数据更新于 {ago(meta.last_success_at ?? meta.generated_at, now)}
      </span>
      {fromCache && <span className="chip !bg-sky-500/15 !text-sky-300">离线 · 显示上次缓存</span>}
      {failed.length > 0 && <span className="chip !bg-amber-500/15 !text-amber-300">缺 {failed.map((m) => m.name).join('、')}</span>}
    </div>
  )
}

function SiteCard({ site, now, query }: { site: SiteCfg; now: Date; query: URLSearchParams }) {
  const f = useJson<Forecast>(forecastPath(site.id))
  const fx = query.get('fx')
  const tod = query.get('tod')
  const scene = useMemo(() => (f.data ? sceneFor(f.data, now, { fx, tod }) : null), [f.data, now, fx, tod])
  const next = f.data ? nextSession(f.data, now) : null
  const days = f.data ? mainByDay(f.data) : []
  const link = href('site', site.id) + (fx || tod ? `?${query.toString()}` : '')

  return (
    <a href={link} className="block overflow-hidden rounded-2xl ring-1 ring-white/5 active:scale-[.99] transition-transform">
      {scene ? (
        <WeatherScene site={site} scene={scene} compact className="h-[236px]">
          <div className="flex h-full flex-col p-3.5">
            <div className="flex items-start justify-between">
              <div>
                <div className="text-lg font-semibold drop-shadow">{site.name}</div>
                <div className="tnum text-[11px] text-white/70">海拔 {site.elevation.toLocaleString()} m</div>
              </div>
              <div className="glass flex items-center gap-1.5 rounded-full py-1 pl-2 pr-2.5 text-sm">
                <WeatherIcon kind={scene.kind} tod={scene.tod} size={17} />
                <span>{scene.label}</span>
                {scene.temp != null && <span className="tnum text-white/80">{Math.round(scene.temp)}°</span>}
              </div>
            </div>
            <div className="mt-auto">
              {next ? (
                <div className="flex items-end justify-between gap-2">
                  <div>
                    <div className="text-[11px] text-white/70">下一次金山{next.main ? '' : '（次场）'}</div>
                    <div className="tnum text-2xl font-semibold leading-tight">
                      {sessionWord(next.kind, next.date, now)} {fmtTime(next.time)}
                    </div>
                    <div className="tnum text-xs text-gold2/90">还有 {countdown(next.window_start, now)}</div>
                  </div>
                  <IndexBadge index={next.index} label={next.label} />
                </div>
              ) : (
                <div className="text-sm text-white/70">暂无金山时刻</div>
              )}
              <WeekBars days={days} now={now} />
            </div>
          </div>
        </WeatherScene>
      ) : (
        <div className="flex h-[236px] items-center justify-center bg-panel text-sm text-mute">
          {f.error ? `${site.name}：数据读取失败` : `${site.name} 加载中…`}
        </div>
      )}
    </a>
  )
}

function WeekBars({ days, now }: { days: ReturnType<typeof mainByDay>; now: Date }) {
  return (
    <div className="glass mt-2.5 grid grid-cols-7 gap-1 rounded-xl px-2 pb-1.5 pt-2">
      {days.slice(0, 7).map(({ date, main }) => {
        const past = Date.parse(main.window_end) < now.getTime()
        const c = INDEX_COLORS[main.index]
        return (
          <div key={date} className={`flex flex-col items-center gap-1 ${past ? 'opacity-35' : ''}`} title={`${date} 指数 ${main.index}`}>
            <div className="flex h-8 w-full items-end justify-center">
              <div className="tnum flex w-4 items-start justify-center rounded-[3px] text-[9px] font-semibold leading-3 text-ink" style={{ height: `${main.index * 20}%`, minHeight: 12, background: c }}>
                {main.index}
              </div>
            </div>
            <div className="tnum text-[10px] leading-none text-white/75">{relDay(date, now) === '今天' ? '今天' : weekday(date)}</div>
          </div>
        )
      })}
    </div>
  )
}
