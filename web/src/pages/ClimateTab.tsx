import { useMemo, useState } from 'react'
import EChart, { AXIS, TOOLTIP } from '../components/EChart'
import { climatePath, STATIONS, useJson, type SiteCfg } from '../lib/data'
import type { Climate } from '../lib/types'
import { pct } from '../lib/format'

export default function ClimateTab({ site }: { site: SiteCfg }) {
  const c = useJson<Climate>(climatePath(site.id))
  const [month, setMonth] = useState(() => new Date(Date.now() + 8 * 3600e3).getUTCMonth() + 1)
  const station = STATIONS[site.climate_station]

  if (c.loading) return <p className="py-6 text-center text-sm text-mute">加载中…</p>
  if (!c.data)
    return (
      <div className="rounded-2xl bg-panel p-4 text-sm leading-6 text-mute ring-1 ring-line">
        气候数据尚未生成。在本地运行 <code className="text-white">python3 climate/build_climate.py</code> 后会出现在这里（ERA5 2011–2025 年）。
      </div>
    )
  const m = c.data.months[month - 1]
  const tmin = station?.monthly_tmin[month - 1]
  const tmax = station?.monthly_tmax[month - 1]

  return (
    <div className="space-y-4">
      <div className="no-scrollbar -mx-4 flex gap-1.5 overflow-x-auto px-4">
        {Array.from({ length: 12 }, (_, i) => i + 1).map((mo) => (
          <button
            key={mo}
            onClick={() => setMonth(mo)}
            className={`shrink-0 rounded-full px-3 py-1 text-sm ${mo === month ? 'bg-gold font-medium text-ink' : 'bg-panel text-mute ring-1 ring-line'}`}
          >
            {mo}月
          </button>
        ))}
      </div>

      <section className="grid grid-cols-2 gap-2">
        <Stat label="金山时段峰顶露出" value={pct(m.main_exposed)} hi />
        <Stat label="金山时段全景通透" value={pct(m.main_panorama)} />
        <Stat label="ERA5 降水日数（陡峭地形偏多）" value={`${m.precip_days.toFixed(1)} 天`} />
        <Stat
          label={station ? `${station.name}常年气温` : '常年气温'}
          value={tmin != null && tmax != null ? `${tmin}°~${tmax}°` : '待补齐'}
          small
        />
      </section>

      <DiurnalChart c={c.data} month={month} />
      <NightsChart nights={m.nights} />
      <YearlyChart yearly={m.yearly} />
      <p className="text-[11px] leading-5 text-mute">
        来源：ERA5 再分析 {c.data.years[0]}–{c.data.years[1]} 年，每 3 小时一次，查询点为机位与主峰连线中点。“露出”指中层云 ≤ 30%。气温用气象站常年值（ERA5 在陡峭地形偏冷）；ERA5 降水在高山峡谷明显偏多，降水日数只作相对比较。
      </p>
    </div>
  )
}

function Stat({ label, value, hi, small }: { label: string; value: string; hi?: boolean; small?: boolean }) {
  return (
    <div className="rounded-2xl bg-panel p-3 ring-1 ring-line">
      <div className="text-[11px] text-mute">{label}</div>
      <div className={`tnum mt-0.5 font-semibold ${small ? 'text-lg leading-8' : 'text-2xl'} ${hi ? 'text-gold2' : ''}`}>{value}</div>
    </div>
  )
}

function DiurnalChart({ c, month }: { c: Climate; month: number }) {
  const m = c.months[month - 1]
  const opt = useMemo(
    () => ({
      grid: { left: 36, right: 10, top: 30, bottom: 24 },
      tooltip: { ...TOOLTIP, valueFormatter: (v: number) => `${v}%` },
      legend: { top: 0, left: 0, itemWidth: 10, itemHeight: 6, textStyle: { color: '#8792a8', fontSize: 10 } },
      xAxis: { type: 'category', data: m.slots.map((s) => `${String(s.hour).padStart(2, '0')}时`), ...AXIS, splitLine: { show: false } },
      yAxis: { type: 'value', max: 100, ...AXIS, axisLabel: { ...AXIS.axisLabel, formatter: '{value}%' } },
      series: [
        { name: '峰顶露出', type: 'line', smooth: true, data: m.slots.map((s) => Math.round(s.exposed * 100)), lineStyle: { color: '#f6b93b', width: 2 }, itemStyle: { color: '#f6b93b' }, areaStyle: { color: 'rgba(246,185,59,.12)' } },
        { name: '全景通透', type: 'line', smooth: true, data: m.slots.map((s) => Math.round(s.panorama * 100)), lineStyle: { color: '#8ad1c2' }, itemStyle: { color: '#8ad1c2' } },
        { name: '云海托峰', type: 'line', smooth: true, data: m.slots.map((s) => Math.round(s.cloud_sea * 100)), lineStyle: { color: '#7aa7f0', type: 'dashed' }, itemStyle: { color: '#7aa7f0' } },
      ],
    }),
    [c, month],
  )
  return (
    <section className="rounded-2xl bg-panel p-3 ring-1 ring-line">
      <h3 className="text-sm font-medium">一天中各时段的露峰概率</h3>
      <EChart option={opt} height={190} />
    </section>
  )
}

function NightsChart({ nights }: { nights: number[] }) {
  const opt = useMemo(
    () => ({
      grid: { left: 36, right: 14, top: 24, bottom: 24 },
      tooltip: { ...TOOLTIP, valueFormatter: (v: number) => `${v}%` },
      xAxis: { type: 'category', data: nights.map((_, i) => `${i + 1}晚`), ...AXIS, splitLine: { show: false } },
      yAxis: { type: 'value', max: 100, ...AXIS, axisLabel: { ...AXIS.axisLabel, formatter: '{value}%' } },
      series: [{ type: 'line', data: nights.map((x) => Math.round(x * 100)), lineStyle: { color: '#f6b93b', width: 2 }, itemStyle: { color: '#f6b93b' }, symbolSize: 6, label: { show: true, color: '#ffd98a', fontSize: 10, formatter: '{c}%' } }],
    }),
    [nights],
  )
  return (
    <section className="rounded-2xl bg-panel p-3 ring-1 ring-line">
      <h3 className="text-sm font-medium">住 N 晚，至少碰上一次金山</h3>
      <EChart option={opt} height={170} />
    </section>
  )
}

function YearlyChart({ yearly }: { yearly: { year: number; exposed: number }[] }) {
  const opt = useMemo(
    () => ({
      grid: { left: 36, right: 10, top: 12, bottom: 24 },
      tooltip: { ...TOOLTIP, valueFormatter: (v: number) => `${v}%` },
      xAxis: { type: 'category', data: yearly.map((y) => String(y.year).slice(2)), ...AXIS, splitLine: { show: false } },
      yAxis: { type: 'value', max: 100, ...AXIS, axisLabel: { ...AXIS.axisLabel, formatter: '{value}%' } },
      series: [{ type: 'bar', barWidth: 10, data: yearly.map((y) => Math.round(y.exposed * 100)), itemStyle: { color: '#c9a77a', borderRadius: [3, 3, 0, 0] } }],
    }),
    [yearly],
  )
  return (
    <section className="rounded-2xl bg-panel p-3 ring-1 ring-line">
      <h3 className="text-sm font-medium">年际差异 · 当月金山时段露峰比例</h3>
      <EChart option={opt} height={160} />
    </section>
  )
}
