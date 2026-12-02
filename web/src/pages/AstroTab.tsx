import { useMemo } from 'react'
import { addDays, bearing, bodyPosition, dayAstro, moonPeakAlignments, peakApparentAltitude, type DayAstro } from '../lib/astro'
import { peakById, useNow, type SiteCfg } from '../lib/data'
import { compassWord, fmtMonthDay, fmtTime, relDay, todayBj } from '../lib/format'

export default function AstroTab({ site }: { site: SiteCfg }) {
  const now = useNow(60_000)
  const peak = peakById(site.peak)
  const today = todayBj(now)
  const days = useMemo(() => Array.from({ length: 7 }, (_, i) => dayAstro(site, peak, addDays(today, i), site.peak_light_altitude)), [site, peak, today])
  const align = useMemo(() => moonPeakAlignments(site, peak, today, 7), [site, peak, today])
  const toPeak = bearing(site, peak)
  const moon = bodyPosition('moon', now, site)
  const sun = bodyPosition('sun', now, site)

  return (
    <div className="space-y-4">
      <section className="rounded-2xl bg-panel p-3 ring-1 ring-line">
        <h3 className="text-sm font-medium">光线方向</h3>
        <p className="text-[11px] text-mute">从机位看：主峰在 {compassWord(toPeak)}（{toPeak.toFixed(0)}°），视高度 {peakApparentAltitude(site, peak).toFixed(1)}°</p>
        <Compass toPeak={toPeak} today={days[0]} moonAz={moon.azimuth} moonAlt={moon.altitude} sunAz={sun.azimuth} sunAlt={sun.altitude} />
      </section>

      <section className="rounded-2xl bg-panel ring-1 ring-line">
        <h3 className="px-3 pt-3 text-sm font-medium">未来 7 天</h3>
        <div className="divide-y divide-line">
          {days.map((d) => (
            <DayRow key={d.date} d={d} now={now} />
          ))}
        </div>
      </section>

      <section className="rounded-2xl bg-panel p-3 ring-1 ring-line">
        <h3 className="text-sm font-medium">月亮与主峰同框</h3>
        <p className="mb-2 text-[11px] text-mute">月亮方位与主峰相差 ≤ 12°，高度在峰顶以上 20° 以内，且太阳已落或未升</p>
        {align.length === 0 ? (
          <p className="py-2 text-sm text-mute">未来 7 天没有同框机会</p>
        ) : (
          <ul className="space-y-1.5">
            {align.map((a) => (
              <li key={a.start.toISOString()} className="flex items-center justify-between rounded-xl bg-panel2 px-3 py-2 text-sm">
                <span className="tnum">
                  {relDay(todayBj(a.best), now)} {fmtTime(a.start)}–{fmtTime(a.end)}
                </span>
                <span className="tnum text-xs text-mute">
                  最佳 {fmtTime(a.best)} · {a.phaseName} {Math.round(a.illum * 100)}%
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}

function DayRow({ d, now }: { d: DayAstro; now: Date }) {
  const cell = (label: string, v: string, hi = false) => (
    <div>
      <div className="text-[10px] text-mute">{label}</div>
      <div className={`tnum text-[13px] ${hi ? 'text-gold2' : ''}`}>{v}</div>
    </div>
  )
  return (
    <div className="px-3 py-2.5">
      <div className="mb-1.5 flex items-center justify-between text-sm">
        <span>
          {relDay(d.date, now)} <span className="tnum text-xs text-mute">{fmtMonthDay(d.date)}</span>
        </span>
        <span className="text-xs text-mute">
          {d.moonPhaseName} {Math.round(d.moonIllum * 100)}%
        </span>
      </div>
      <div className="grid grid-cols-4 gap-y-1.5">
        {cell('峰顶首照', fmtTime(d.peakFirstLight), true)}
        {cell('日出', fmtTime(d.sunrise))}
        {cell('日落', fmtTime(d.sunset))}
        {cell('峰顶末照', fmtTime(d.peakLastLight), true)}
        {cell('民用晨光', fmtTime(d.civilDawn))}
        {cell('天文晨光', fmtTime(d.astroDawn))}
        {cell('民用昏影', fmtTime(d.civilDusk))}
        {cell('天文昏影', fmtTime(d.astroDusk))}
        {cell('月出', fmtTime(d.moonrise))}
        {cell('月落', fmtTime(d.moonset))}
      </div>
    </div>
  )
}

function Compass(props: { toPeak: number; today: DayAstro; moonAz: number; moonAlt: number; sunAz: number; sunAlt: number }) {
  const { toPeak, today, moonAz, moonAlt, sunAz, sunAlt } = props
  const R = 92
  const c = 120
  const pt = (az: number, r = R) => [c + r * Math.sin((az * Math.PI) / 180), c - r * Math.cos((az * Math.PI) / 180)]
  const ray = (az: number | null, color: string, label: string, dash = false) => {
    if (az == null) return null
    const [x, y] = pt(az)
    const [lx, ly] = pt(az, R + 16)
    return (
      <g key={label}>
        <line x1={c} y1={c} x2={x} y2={y} stroke={color} strokeWidth={2} strokeDasharray={dash ? '4 3' : undefined} />
        <circle cx={x} cy={y} r={4} fill={color} />
        <text x={lx} y={ly} fill={color} fontSize="11" textAnchor="middle" dominantBaseline="middle">
          {label}
        </text>
      </g>
    )
  }
  const [px, py] = pt(toPeak, R - 6)
  return (
    <div className="flex flex-col items-center">
      <svg viewBox="0 0 240 240" className="w-[250px] max-w-full" role="img" aria-label="光线方向罗盘">
        <circle cx={c} cy={c} r={R} fill="#0f1626" stroke="#2a3550" />
        <circle cx={c} cy={c} r={R * 0.55} fill="none" stroke="#1c2539" />
        {['北', '东', '南', '西'].map((t, i) => {
          const [x, y] = pt(i * 90, R - 12)
          return (
            <text key={t} x={x} y={y} fill="#8792a8" fontSize="11" textAnchor="middle" dominantBaseline="middle">
              {t}
            </text>
          )
        })}
        {ray(today.sunriseAz, '#f6b93b', '日出')}
        {ray(today.sunsetAz, '#f0805d', '日落')}
        {moonAlt > -2 && ray(moonAz, '#c9d4ea', '月亮', true)}
        {sunAlt > 0 && ray(sunAz, '#ffe28a', '太阳', true)}
        <g transform={`translate(${px} ${py})`}>
          <path d="M-11 7 L0 -10 L11 7 Z" fill="#e8ecf4" />
          <path d="M-4 -3.5 L0 -10 L4 -3.5 L1.5 -2 L0 -4 L-1.5 -2 Z" fill="#f6b93b" />
        </g>
        <circle cx={c} cy={c} r={3.5} fill="#f6b93b" />
      </svg>
      <div className="mt-1 flex flex-wrap justify-center gap-1.5 text-[11px]">
        <span className="chip">▲ 主峰 {toPeak.toFixed(0)}°</span>
        {today.sunriseAz != null && <span className="chip">日出 {today.sunriseAz.toFixed(0)}°</span>}
        {today.sunsetAz != null && <span className="chip">日落 {today.sunsetAz.toFixed(0)}°</span>}
        <span className="chip">月亮 {moonAz.toFixed(0)}° / 高 {moonAlt.toFixed(0)}°</span>
      </div>
    </div>
  )
}
