import { describe, it, expect } from 'vitest'
import params from '../config/index-params.json'
import { detWeight, indexFor, interp, windowPrecip, scoreWindow } from '../fetcher/score'

const times = ['2026-12-03T07:00', '2026-12-03T08:00', '2026-12-03T09:00']
const at = (hm: string) => new Date(`2026-12-03T${hm}:00+08:00`)

describe('金山指数', () => {
  it('分档与权重只来自配置', () => {
    expect(indexFor(params, 0.8).index).toBe(5)
    expect(indexFor(params, 0.79).index).toBe(4)
    expect(indexFor(params, 0.19).index).toBe(1)
    expect(detWeight(params, 1)).toBe(0.6)
    expect(detWeight(params, 4)).toBe(0.4)
    expect(detWeight(params, 7)).toBe(0.2)
  })

  it('逐小时线性插值', () => {
    expect(interp(times, [0, 60, 0], at('07:30'))).toBeCloseTo(30)
    expect(interp(times, [0, null, 40], at('08:00'))).toBe(40)
  })

  it('窗口降水按重叠比例累加（precipitation 为前 1 小时累计）', () => {
    // 07:40–08:20：07:00–08:00 这一小时重叠 20 分钟，08:00–09:00 重叠 20 分钟
    expect(windowPrecip(times, [0, 0.6, 0.3], at('07:40'), at('08:20'))).toBeCloseTo(0.6 / 3 + 0.3 / 3)
  })

  it('确定性与集合按时效加权，光路有云再乘惩罚', () => {
    const w = { date: '2026-12-03', dayIndex: 1, kind: 'morning' as const, main: true, time: at('08:00'), start: at('07:40'), end: at('08:20'), sunAz: 115, angle: 150 }
    const det = [
      { id: 'a', time: times, low: [0, 0, 0], mid: [10, 10, 10], high: [0, 0, 0], precip: [0, 0, 0] },
      { id: 'b', time: times, low: [0, 0, 0], mid: [90, 90, 90], high: [0, 0, 0], precip: [0, 0, 0] },
    ]
    const ens = Array.from({ length: 4 }, (_, i) => ({ model: 'e', hasMid: true, time: times, mid: [i < 1 ? 0 : 80, i < 1 ? 0 : 80, 0], low: [], total: [], precip: [0, 0, 0] }))
    const s = scoreWindow(w, det, ens, null, params, null)
    expect(s.det_ratio).toBe(0.5)
    expect(s.ens_ratio).toBe(0.25)
    expect(s.p).toBeCloseTo(0.6 * 0.5 + 0.4 * 0.25)
    expect(s.tags).toContain('模型分歧大')
    const blocked = scoreWindow(w, det, ens, { time: times, mid: [90, 90, 90], high: [0, 0, 0] }, params, null)
    expect(blocked.p).toBeCloseTo((0.6 * 0.5 + 0.4 * 0.25) * 0.7)
    expect(blocked.reason).toContain('日出方向有云')
  })
})
