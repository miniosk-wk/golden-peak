import type { FxKind, Tod } from '../lib/weather'

const S = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.7, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const }
const cloud = 'M7 18h10a4 4 0 0 0 .6-7.96A5.5 5.5 0 0 0 7.1 9.3 4.35 4.35 0 0 0 7 18z'

/** 简洁的线性天气图标（内联 SVG，无外链） */
export function WeatherIcon({ kind, tod, size = 20 }: { kind: FxKind; tod: Tod; size?: number }) {
  const night = tod === 'night' || tod === 'blue'
  const sun = (
    <g>
      <circle cx="12" cy="12" r="4" />
      {[0, 45, 90, 135, 180, 225, 270, 315].map((a) => (
        <line key={a} x1="12" y1="3" x2="12" y2="5" transform={`rotate(${a} 12 12)`} />
      ))}
    </g>
  )
  const moon = <path d="M19 14.5A7.5 7.5 0 0 1 9.5 5a7.5 7.5 0 1 0 9.5 9.5z" />
  let body
  switch (kind) {
    case 'clear':
      body = night ? moon : sun
      break
    case 'partly':
      body = (
        <g>
          <g transform="translate(-3 -4) scale(.75)">{night ? moon : sun}</g>
          <path d={cloud} transform="translate(2 1) scale(.85)" />
        </g>
      )
      break
    case 'cloudy':
    case 'overcast':
      body = <path d={cloud} />
      break
    case 'fog':
      body = (
        <g>
          <path d="M4 9h16M3 13h18M5 17h14" />
        </g>
      )
      break
    case 'drizzle':
    case 'rain':
    case 'sleet':
    case 'snow':
    case 'thunder':
      body = (
        <g>
          <path d={cloud} transform="translate(0 -4)" />
          {kind === 'snow' || kind === 'sleet' ? (
            <g>
              <circle cx="8" cy="19" r=".8" fill="currentColor" />
              <circle cx="12" cy="21" r=".8" fill="currentColor" />
              <circle cx="16" cy="19" r=".8" fill="currentColor" />
            </g>
          ) : null}
          {kind === 'rain' || kind === 'drizzle' || kind === 'sleet' ? <path d="M9 17l-1 3M13 17l-1 3M17 17l-1 3" /> : null}
          {kind === 'thunder' ? <path d="M12.5 15l-2 3.5h3l-2 3.5" /> : null}
        </g>
      )
      break
  }
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" {...S} aria-hidden>
      {body}
    </svg>
  )
}

export function IndexBadge({ index, label, size = 'md' }: { index: number; label?: string; size?: 'sm' | 'md' | 'lg' }) {
  const colors: Record<number, string> = { 5: '#f6b93b', 4: '#e9a23b', 3: '#c9a77a', 2: '#8a93a6', 1: '#5b6475' }
  const c = colors[index] ?? '#5b6475'
  const dim = size === 'lg' ? 'h-14 w-14 text-3xl' : size === 'sm' ? 'h-7 w-7 text-sm' : 'h-10 w-10 text-xl'
  return (
    <div className="flex items-center gap-2">
      <div
        className={`${dim} tnum flex shrink-0 items-center justify-center rounded-full font-semibold`}
        style={{ background: `${c}22`, color: c, boxShadow: `inset 0 0 0 1.5px ${c}` }}
        aria-label={`金山指数 ${index}`}
      >
        {index}
      </div>
      {label && <span className="text-sm font-medium" style={{ color: c }}>{label}</span>}
    </div>
  )
}

export function Back() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" {...S} strokeWidth={2}>
      <path d="M15 5l-7 7 7 7" />
    </svg>
  )
}
