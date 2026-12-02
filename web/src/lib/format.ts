// 显示一律用北京时间
const TZ = 'Asia/Shanghai'

const hm = new Intl.DateTimeFormat('zh-CN', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hour12: false })
const md = new Intl.DateTimeFormat('zh-CN', { timeZone: TZ, month: 'numeric', day: 'numeric' })

export const toDate = (x: string | Date) => (x instanceof Date ? x : new Date(x))

export function fmtTime(x: string | Date | null | undefined): string {
  if (!x) return '—'
  return hm.format(toDate(x))
}

export function fmtMonthDay(x: string | Date): string {
  if (typeof x === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(x)) {
    const [, m, d] = x.split('-')
    return `${+m}月${+d}日`
  }
  return md.format(toDate(x))
}

const WEEK = ['周日', '周一', '周二', '周三', '周四', '周五', '周六']
export function weekday(dateStr: string): string {
  return WEEK[new Date(`${dateStr}T12:00:00+08:00`).getUTCDay()]
}

export function todayBj(now = new Date()): string {
  return new Date(now.getTime() + 8 * 3600e3).toISOString().slice(0, 10)
}

export function relDay(dateStr: string, now = new Date()): string {
  const diff = Math.round((Date.parse(`${dateStr}T00:00:00+08:00`) - Date.parse(`${todayBj(now)}T00:00:00+08:00`)) / 86400e3)
  return ['今天', '明天', '后天'][diff] ?? weekday(dateStr)
}

export function sessionWord(kind: 'morning' | 'evening', dateStr: string, now = new Date()): string {
  const r = relDay(dateStr, now)
  const t = kind === 'morning' ? '早' : '晚'
  if (r === '今天') return kind === 'morning' ? '今早' : '今晚'
  if (r === '明天') return `明${t}`
  if (r === '后天') return `后天${kind === 'morning' ? '清晨' : '傍晚'}`
  return `${r}${kind === 'morning' ? '清晨' : '傍晚'}`
}

export function countdown(target: string | Date, now = new Date()): string {
  const ms = toDate(target).getTime() - now.getTime()
  if (ms <= 0) return '正在进行'
  const m = Math.floor(ms / 60e3)
  const d = Math.floor(m / 1440)
  const h = Math.floor((m % 1440) / 60)
  const mm = m % 60
  if (d > 0) return `${d}天${h}小时`
  if (h > 0) return `${h}小时${mm}分`
  return `${mm}分钟`
}

export function ago(iso: string, now = new Date()): string {
  const m = Math.max(0, Math.round((now.getTime() - Date.parse(iso)) / 60e3))
  if (m < 1) return '刚刚'
  if (m < 60) return `${m} 分钟前`
  const h = Math.floor(m / 60)
  if (h < 48) return `${h} 小时前`
  return `${Math.floor(h / 24)} 天前`
}

export const pct = (x: number | null | undefined) => (x == null ? '—' : `${Math.round(x * 100)}%`)

export function compassWord(az: number): string {
  const names = ['北', '东北偏北', '东北', '东北偏东', '东', '东南偏东', '东南', '东南偏南', '南', '西南偏南', '西南', '西南偏西', '西', '西北偏西', '西北', '西北偏北']
  return names[Math.round(az / 22.5) % 16]
}

export const INDEX_COLORS: Record<number, string> = {
  5: '#f6b93b',
  4: '#e9a23b',
  3: '#c9a77a',
  2: '#8a93a6',
  1: '#5b6475',
}

export const MODEL_NAMES: Record<string, string> = {
  ecmwf_ifs025: 'ECMWF',
  ecmwf_aifs025_single: 'AIFS',
  gfs_seamless: 'GFS',
  icon_seamless: 'ICON',
  jma_seamless: 'JMA',
  gem_seamless: 'GEM',
  gfs025: 'GFS 集合',
}
