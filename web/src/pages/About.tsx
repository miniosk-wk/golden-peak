import { useMemo, useState } from 'react'
import WeatherScene from '../components/WeatherScene'
import { Back, WeatherIcon } from '../components/Icon'
import { metaPath, SITES, useJson } from '../lib/data'
import type { Meta } from '../lib/types'
import { FX_KINDS, TODS, labelFor, previewValues, type FxKind, type Scene, type Tod } from '../lib/weather'
import { INDEX_COLORS } from '../lib/format'
import params from '../../../config/index-params.json'

export default function About({ query }: { query: URLSearchParams }) {
  const meta = useJson<Meta>(metaPath)
  return (
    <div className="safe-bottom px-4 pb-10">
      <header className="safe-top flex items-center gap-2 pb-3">
        <a href="#/" className="-ml-2 flex h-9 w-9 items-center justify-center" aria-label="返回">
          <Back />
        </a>
        <h1 className="text-lg font-semibold">说明</h1>
      </header>

      <Block title="金山指数">
        <p>指数 1–5 是“金山时刻峰顶露出的概率”分成的五档。金山时刻 = 峰顶首照（清晨）或末照（傍晚）前后 {params.window_minutes} 分钟；太阳在机位身后的一端是顺光主场，另一端标为“次场”。</p>
        <div className="mt-2 space-y-1">
          {params.index_bins.map((b, i) => {
            const hi = i === 0 ? '100%' : `${Math.round(params.index_bins[i - 1].min * 100)}%`
            return (
              <div key={b.index} className="flex items-center gap-2">
                <span className="tnum flex h-6 w-6 items-center justify-center rounded-full text-xs font-semibold" style={{ color: INDEX_COLORS[b.index], boxShadow: `inset 0 0 0 1.5px ${INDEX_COLORS[b.index]}` }}>
                  {b.index}
                </span>
                <span className="w-16">{b.label}</span>
                <span className="tnum text-mute">
                  {Math.round(b.min * 100)}% – {hi}
                </span>
              </div>
            )
          })}
        </div>
        <p className="mt-2">判定“露峰”：峰顶高度所在的中层云 ≤ {params.mid_cloud_max}%，且窗口内降水 &lt; {params.precip_max_mm} mm。多个确定性模型与集合成员各算露峰比例，按预报时效加权（第 1–2 天确定性占 0.6，第 3–4 天 0.4，第 5–7 天 0.2）；太阳方向 {params.light_path.distance_km} km 处中云或高云 &gt; {params.light_path.cloud_max}% 时再乘 {params.light_path.penalty}。</p>
      </Block>

      <Block title="实景天气">
        <p>每个机位卡片和详情页顶部用实景照片做背景，并按机位的实时天气叠加特效：中层云飘在峰顶高度（遮峰），低云飘在峰下（云海），高云是天顶的卷云；雨、雪、雨夹雪是粒子，雷阵雨有闪电；夜晚、蓝调、金山时刻会调整照片的明暗与色调。实况每小时随数据更新，超过 2 小时就改用逐时预报。</p>
        <EffectsPreview initial={query} />
      </Block>

      <Block title="数据来源">
        <p>预报：Open-Meteo（ECMWF IFS、ECMWF AIFS、GFS、ICON、JMA、GEM 六个确定性模型；ECMWF、GFS 两套集合预报）。气候：ERA5 再分析。天文：本机用 astronomy-engine 计算，峰顶首照阈值 −2.0° 已用 2024-01-01 梅里雪山 08:11 首照校准。手机只读取本站的 JSON，不直连境外接口。</p>
        {meta.data && (
          <ul className="mt-2 space-y-0.5 text-xs">
            {meta.data.models.map((m) => (
              <li key={`${m.kind}-${m.id}`} className="flex justify-between">
                <span>{m.name}{m.members ? `（${m.members} 成员）` : ''}</span>
                <span className={m.ok ? 'text-emerald-300' : 'text-red-300'}>{m.ok ? '正常' : '失败'}</span>
              </li>
            ))}
            {meta.data.notes.map((n) => (
              <li key={n} className="text-mute">· {n}</li>
            ))}
          </ul>
        )}
      </Block>

      <Block title="局限">
        <ul className="list-disc space-y-1 pl-4">
          <li>山顶附近的小块云（地形云、旗云）模型分辨率看不到，指数高也可能被一朵云挡住。</li>
          <li>第 4–7 天只看趋势，越往后越不准。</li>
          <li>GFS 在 3,000 m 以上的低云几乎恒为 0，只用它的中、高云；GFS 集合没有分层云，用总云量代替。</li>
          <li>直白村暂无实景照片，借用同一主峰的索松村照片。</li>
        </ul>
      </Block>
    </div>
  )
}

function Block({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mb-4 rounded-2xl bg-panel p-4 text-sm leading-6 text-[#c9d1e0] ring-1 ring-line">
      <h2 className="mb-1.5 text-base font-medium text-white">{title}</h2>
      {children}
    </section>
  )
}

function EffectsPreview({ initial }: { initial: URLSearchParams }) {
  const [siteId, setSiteId] = useState(initial.get('site') ?? 'feilaisi')
  const [kind, setKind] = useState<FxKind>((initial.get('fx') as FxKind) ?? 'snow')
  const [tod, setTod] = useState<Tod>((initial.get('tod') as Tod) ?? 'golden')
  const site = SITES.find((s) => s.id === siteId) ?? SITES[0]
  const scene: Scene = useMemo(() => {
    const v = previewValues(kind)
    return { kind, tod, label: labelFor(kind, tod, v.rate), temp: kind === 'snow' ? -4 : 3, wind: 12, rh: 80, source: '预览', time: null, ...v }
  }, [kind, tod])
  const btn = (active: boolean) => `shrink-0 rounded-full px-2.5 py-1 text-xs ${active ? 'bg-gold text-ink font-medium' : 'bg-panel2 text-mute'}`
  return (
    <div className="mt-3">
      <WeatherScene site={site} scene={scene} className="h-[300px] rounded-xl">
        <div className="flex h-full items-end p-3">
          <span className="glass flex items-center gap-1.5 rounded-full px-2.5 py-1 text-sm">
            <WeatherIcon kind={kind} tod={tod} size={18} /> {site.name} · {scene.label}
          </span>
        </div>
      </WeatherScene>
      <div className="no-scrollbar mt-2 flex gap-1.5 overflow-x-auto">
        {SITES.filter((s) => s.id !== 'zhibai').map((s) => (
          <button key={s.id} className={btn(s.id === siteId)} onClick={() => setSiteId(s.id)}>
            {s.name}
          </button>
        ))}
      </div>
      <div className="no-scrollbar mt-1.5 flex gap-1.5 overflow-x-auto">
        {FX_KINDS.map((k) => (
          <button key={k.kind} className={btn(k.kind === kind)} onClick={() => setKind(k.kind)}>
            {k.label}
          </button>
        ))}
      </div>
      <div className="mt-1.5 flex gap-1.5">
        {TODS.map((t) => (
          <button key={t.tod} className={btn(t.tod === tod)} onClick={() => setTod(t.tod)}>
            {t.label}
          </button>
        ))}
      </div>
    </div>
  )
}
