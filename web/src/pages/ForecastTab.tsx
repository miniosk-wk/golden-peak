import { useMemo, useState } from 'react'
import EChart, { AXIS, TOOLTIP } from '../components/EChart'
import { IndexBadge } from '../components/Icon'
import { mainByDay } from '../lib/data'
import type { Forecast, Session } from '../lib/types'
import { fmtMonthDay, fmtTime, INDEX_COLORS, MODEL_NAMES, pct, relDay } from '../lib/format'

export default function ForecastTab({ f, now }: { f: Forecast; now: Date }) {
  const days = useMemo(() => mainByDay(f), [f])
  const firstOpen = days.find((d) => Date.parse(d.main.window_end) > now.getTime())?.date ?? days[0]?.date
  const [open, setOpen] = useState<string | null>(firstOpen)
  return (
    <div className="space-y-4">
      <section className="space-y-2">
        {days.map(({ date, main, others }) => {
          const past = Date.parse(main.window_end) < now.getTime()
          const isOpen = open === date
          return (
            <div key={date} className={`overflow-hidden rounded-2xl bg-panel ring-1 ring-line ${past ? 'opacity-60' : ''}`}>
              <button className="w-full px-3.5 py-3 text-left" onClick={() => setOpen(isOpen ? null : date)} aria-expanded={isOpen}>
                <div className="flex items-center gap-3">
                  <div className="w-[68px] shrink-0">
                    <div className="text-sm font-medium">{relDay(date, now)}</div>
                    <div className="tnum text-[11px] text-mute">{fmtMonthDay(date)}</div>
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="tnum text-[15px]">
                      {main.kind === 'morning' ? '清晨' : '傍晚'} {fmtTime(main.window_start)}–{fmtTime(main.window_end)}
                      {!main.main && <span className="ml-1 text-xs text-mute">（次场）</span>}
                    </div>
                    <div className="truncate text-xs text-mute">{main.reason}</div>
                  </div>
                  <IndexBadge index={main.index} size="sm" label={main.label} />
                </div>
                <div className="mt-2 flex flex-wrap gap-1.5 pl-[80px]">
                  {main.tags.map((t) => (
                    <span key={t} className={`chip ${t === '模型分歧大' ? '!bg-amber-500/15 !text-amber-300' : ''}`}>{t}</span>
                  ))}
                  <span className="chip tnum">露峰 {pct(main.p)}</span>
                  {main.climate_normal != null && <span className="chip tnum">常年 {pct(main.climate_normal)}</span>}
                  {(main.cloud_sea_prob ?? 0) >= 0.5 && <span className="chip !text-sky-200">可能云海托峰</span>}
                  {(main.panorama_prob ?? 0) >= 0.5 && <span className="chip !text-emerald-200">全景通透</span>}
                </div>
              </button>
              {isOpen && <DayDetail f={f} date={date} main={main} others={others} />}
            </div>
          )
        })}
      </section>
      <EnsembleChart days={days} />
    </div>
  )
}

function DayDetail({ f, date, main, others }: { f: Forecast; date: string; main: Session; others: Session[] }) {
  return (
    <div className="space-y-4 border-t border-line px-3 pb-4 pt-3">
      <HourlyCharts f={f} date={date} sessions={[main, ...others]} />
      <ModelCompare s={main} />
      {others.map((o) => (
        <div key={o.time} className="flex items-center justify-between rounded-xl bg-panel2 px-3 py-2 text-xs">
          <span className="text-mute">
            次场 · {o.kind === 'morning' ? '清晨首照' : '傍晚末照'} <span className="tnum text-white">{fmtTime(o.time)}</span>
            <span className="ml-1">（侧光/逆光）</span>
          </span>
          <span className="tnum" style={{ color: INDEX_COLORS[o.index] }}>
            指数 {o.index} · {pct(o.p)}
          </span>
        </div>
      ))}
    </div>
  )
}

function HourlyCharts({ f, date, sessions }: { f: Forecast; date: string; sessions: Session[] }) {
  const h = f.hourly
  const idx = h.time.map((t, i) => (t.startsWith(date) ? i : -1)).filter((i) => i >= 0)
  const hours = idx.map((i) => h.time[i].slice(11, 13))
  const marks = sessions.map((s) => {
    const d = new Date(Date.parse(s.time) + 8 * 3600e3)
    const hr = Math.min(23, Math.round(d.getUTCHours() + d.getUTCMinutes() / 60))
    return {
      xAxis: String(hr).padStart(2, '0'),
      label: { formatter: `金山 ${fmtTime(s.time)}`, color: '#ffd98a', fontSize: 10, position: 'insideEndTop' as const },
      lineStyle: { color: '#f6b93b', type: s.main ? ('solid' as const) : ('dashed' as const), width: 1.5 },
    }
  })
  const markLine = { symbol: 'none', silent: true, data: marks }
  const layers = [
    { name: '高云', arr: h.high },
    { name: '中云', arr: h.mid },
    { name: '低云', arr: h.low },
  ]
  const heat = useMemo(
    () => ({
      grid: { left: 36, right: 8, top: 18, bottom: 22 },
      tooltip: { ...TOOLTIP, trigger: 'item', formatter: (p: any) => `${hours[p.value[0]]}:00 ${layers[p.value[1]].name} ${p.value[2] ?? '—'}%` },
      xAxis: { type: 'category', data: hours, ...AXIS, splitLine: { show: false }, axisLabel: { ...AXIS.axisLabel, interval: 2 } },
      yAxis: { type: 'category', data: layers.map((l) => l.name), ...AXIS, splitLine: { show: false } },
      visualMap: { show: false, min: 0, max: 100, inRange: { color: ['#132036', '#2d3a58', '#6f7b98', '#c9d0de', '#f3f5f9'] } },
      series: [
        {
          type: 'heatmap',
          data: layers.flatMap((l, y) => idx.map((i, x) => [x, y, l.arr ? l.arr[i] : null])),
          itemStyle: { borderColor: '#121a2b', borderWidth: 1 },
          markLine,
        },
      ],
    }),
    [f, date],
  )
  const lines = useMemo(
    () => ({
      grid: { left: 36, right: 34, top: 26, bottom: 22 },
      tooltip: TOOLTIP,
      legend: { top: 0, right: 0, itemWidth: 10, itemHeight: 6, textStyle: { color: '#8792a8', fontSize: 10 } },
      xAxis: { type: 'category', data: hours, ...AXIS, splitLine: { show: false }, axisLabel: { ...AXIS.axisLabel, interval: 2 } },
      yAxis: [
        { type: 'value', name: '°C / mm', nameTextStyle: { color: '#8792a8', fontSize: 9 }, ...AXIS },
        { type: 'value', name: 'km/h', nameTextStyle: { color: '#8792a8', fontSize: 9 }, ...AXIS, splitLine: { show: false } },
      ],
      series: [
        { name: '降水 mm', type: 'bar', data: idx.map((i) => h.precip[i]), itemStyle: { color: '#4f8fe8' }, barWidth: 6, markLine },
        { name: '气温 °C', type: 'line', data: idx.map((i) => h.temp[i]), smooth: true, showSymbol: false, lineStyle: { color: '#f08a5d', width: 2 }, itemStyle: { color: '#f08a5d' } },
        { name: '风速', type: 'line', yAxisIndex: 1, data: idx.map((i) => h.wind[i]), smooth: true, showSymbol: false, lineStyle: { color: '#8ad1c2', width: 1.5, type: 'dashed' }, itemStyle: { color: '#8ad1c2' } },
      ],
    }),
    [f, date],
  )
  return (
    <div>
      <div className="mb-1 flex items-center justify-between text-xs text-mute">
        <span>逐小时云量（{MODEL_NAMES[h.primary_model] ?? h.primary_model}）</span>
        <span>点按查看数值</span>
      </div>
      <EChart option={heat} height={120} />
      <EChart option={lines} height={150} />
      {!h.low && <p className="text-[11px] text-mute">主模型无可靠低云数据，低云行为空。</p>}
    </div>
  )
}

function ModelCompare({ s }: { s: Session }) {
  const entries = Object.entries(s.det)
  const ens = Object.entries(s.ens_by_model)
  const dirWord = s.kind === 'morning' ? '日出方向' : '日落方向'
  return (
    <div>
      <div className="mb-2 flex items-center justify-between">
        <h3 className="text-sm font-medium">多模型对比 · 峰顶高度（中层）云量</h3>
        {s.tags.includes('模型分歧大') ? (
          <span className="chip !bg-amber-500/15 !text-amber-300">分歧大 σ={s.spread_sd}</span>
        ) : (
          <span className="chip !text-emerald-200">模型一致 σ={s.spread_sd}</span>
        )}
      </div>
      <div className="space-y-1.5">
        {entries.map(([id, v]) => (
          <div key={id} className="grid grid-cols-[44px_1fr_auto] items-center gap-2 text-xs">
            <span className="text-mute">{MODEL_NAMES[id] ?? id}</span>
            <div className="relative h-3.5 overflow-hidden rounded bg-panel2">
              <div className="absolute inset-y-0 left-[30%] w-px bg-gold/60" title="露峰阈值 30%" />
              <div className="h-full rounded" style={{ width: `${Math.max(v.M ?? 0, 1.5)}%`, background: v.clear ? '#f6b93b' : '#5b6475' }} />
            </div>
            <span className="tnum whitespace-nowrap text-right">
              中 <span className="inline-block w-8">{v.M ?? '—'}%</span>
              <span className="text-mute">高 <span className="inline-block w-8">{v.H ?? '—'}%</span></span>
              <span className={v.clear ? 'text-gold' : 'text-mute'}>{v.clear ? '露' : '遮'}</span>
            </span>
          </div>
        ))}
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
        {ens.map(([id, e]) => (
          <div key={id} className="rounded-xl bg-panel2 px-3 py-2">
            <div className="text-mute">{id === 'ecmwf_ifs025' ? 'ECMWF 集合' : 'GFS 集合'}{e.usedTotalCloud ? '（总云量）' : ''}</div>
            <div className="tnum mt-0.5 text-sm">
              {e.clear}/{e.n} 成员露峰
            </div>
          </div>
        ))}
      </div>
      <p className="tnum mt-3 text-[11px] leading-5 text-mute">
        露峰概率 = {s.det_weight} × 确定性 {pct(s.det_ratio)} + {Math.round((1 - s.det_weight) * 10) / 10} × 集合 {pct(s.ens_ratio)}
        {s.light_path?.blocked ? ` × 0.7（${dirWord} 60 km 处中云 ${s.light_path.M}%、高云 ${s.light_path.H}%，金光可能被挡）` : ''} = <span className="text-white">{pct(s.p)}</span>
      </p>
    </div>
  )
}

function EnsembleChart({ days }: { days: ReturnType<typeof mainByDay> }) {
  const opt = useMemo(
    () => ({
      grid: { left: 34, right: 8, top: 30, bottom: 24 },
      tooltip: { ...TOOLTIP, valueFormatter: (v: number) => (v == null ? '—' : `${v}%`) },
      legend: { top: 0, left: 0, itemWidth: 10, itemHeight: 6, textStyle: { color: '#8792a8', fontSize: 10 } },
      xAxis: { type: 'category', data: days.map((d) => `第${d.main.day_index}天`), ...AXIS, splitLine: { show: false } },
      yAxis: { type: 'value', max: 100, ...AXIS, axisLabel: { ...AXIS.axisLabel, formatter: '{value}%' } },
      series: [
        {
          name: '集合成员露峰比例',
          type: 'bar',
          barWidth: 14,
          data: days.map((d) => (d.main.ens_ratio == null ? null : Math.round(d.main.ens_ratio * 100))),
          itemStyle: { color: '#f6b93b', borderRadius: [3, 3, 0, 0] },
        },
        {
          name: '确定性模型',
          type: 'line',
          data: days.map((d) => (d.main.det_ratio == null ? null : Math.round(d.main.det_ratio * 100))),
          lineStyle: { color: '#8ad1c2' },
          itemStyle: { color: '#8ad1c2' },
          symbolSize: 5,
        },
      ],
    }),
    [days],
  )
  const n = days[0]?.main.ens_n ?? 0
  return (
    <section className="rounded-2xl bg-panel p-3 ring-1 ring-line">
      <h3 className="text-sm font-medium">集合概率 · 主场峰顶露出</h3>
      <p className="mb-1 text-[11px] text-mute">{n} 个集合成员中满足“中云 ≤ 30% 且无降水”的比例</p>
      <EChart option={opt} height={180} />
    </section>
  )
}
