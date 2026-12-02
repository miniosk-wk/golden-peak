import { useEffect, useRef } from 'react'
import * as echarts from 'echarts/core'
import { BarChart, HeatmapChart, LineChart } from 'echarts/charts'
import { GridComponent, LegendComponent, MarkLineComponent, MarkAreaComponent, TooltipComponent, VisualMapComponent } from 'echarts/components'
import { CanvasRenderer } from 'echarts/renderers'

echarts.use([BarChart, HeatmapChart, LineChart, GridComponent, LegendComponent, MarkLineComponent, MarkAreaComponent, TooltipComponent, VisualMapComponent, CanvasRenderer])

export const AXIS = {
  axisLine: { lineStyle: { color: '#2a3550' } },
  axisTick: { show: false },
  axisLabel: { color: '#8792a8', fontSize: 10 },
  splitLine: { lineStyle: { color: '#1c2539' } },
}
/** 点按显示数值（手机上没有悬停） */
export const TOOLTIP = {
  trigger: 'axis' as const,
  triggerOn: 'mousemove|click' as const,
  confine: true,
  backgroundColor: 'rgba(14,20,36,.95)',
  borderColor: '#2a3550',
  textStyle: { color: '#e8ecf4', fontSize: 12 },
}

export default function EChart({ option, height = 200 }: { option: any; height?: number }) {
  const ref = useRef<HTMLDivElement>(null)
  const inst = useRef<echarts.ECharts | null>(null)
  useEffect(() => {
    if (!ref.current) return
    inst.current = echarts.init(ref.current, undefined, { renderer: 'canvas' })
    const ro = new ResizeObserver(() => inst.current?.resize())
    ro.observe(ref.current)
    return () => {
      ro.disconnect()
      inst.current?.dispose()
    }
  }, [])
  useEffect(() => {
    inst.current?.setOption({ animation: false, textStyle: { fontFamily: 'inherit' }, ...option }, true)
  }, [option])
  return <div ref={ref} style={{ height }} className="w-full" />
}
