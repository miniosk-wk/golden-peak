import { describe, it, expect } from 'vitest'
import sitesCfg from '../config/sites.json'
import { peakLightTimes, goldenSessions, beijingDateStr } from '../web/src/lib/astro'

const peak = (id: string) => sitesCfg.peaks.find((p) => p.id === id)!
const site = (id: string) => sitesCfg.sites.find((s) => s.id === id)!

describe('峰顶首照/末照', () => {
  it('2024-01-01 飞来寺观卡瓦格博首照 08:11（误差 ≤ 5 分钟）', () => {
    const s = site('feilaisi')
    const { first } = peakLightTimes(peak('kawagebo'), '2024-01-01', s.peak_light_altitude)
    expect(first).not.toBeNull()
    const expected = new Date('2024-01-01T08:11:00+08:00')
    const diffMin = Math.abs(first!.getTime() - expected.getTime()) / 60e3
    expect(diffMin).toBeLessThanOrEqual(5)
  })

  it('主场判定：飞来寺为清晨，索松村为傍晚', () => {
    const f = site('feilaisi')
    const fs = goldenSessions(f, peak('kawagebo'), '2026-12-02', f.peak_light_altitude, 120)
    expect(fs.find((x) => x.main)?.kind).toBe('morning')
    const s = site('suosong')
    const ss = goldenSessions(s, peak('namjagbarwa'), '2026-12-02', s.peak_light_altitude, 120)
    expect(ss.find((x) => x.main)?.kind).toBe('evening')
  })

  it('北京日期换算', () => {
    expect(beijingDateStr(new Date('2026-12-02T17:00:00Z'))).toBe('2026-12-03')
  })
})
