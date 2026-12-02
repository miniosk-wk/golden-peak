import type paramsJson from '../config/index-params.json'
import type sitesJson from '../config/sites.json'

export type Params = typeof paramsJson
export type SitesConfig = typeof sitesJson
export type SiteCfg = SitesConfig['sites'][number]
export type PeakCfg = SitesConfig['peaks'][number]

/** 逐小时序列：time 为北京时间 "YYYY-MM-DDTHH:mm" */
export interface HourlySeries {
  time: string[]
  [k: string]: (number | null)[] | string[]
}
