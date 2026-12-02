export interface Session {
  date: string
  day_index: number
  kind: 'morning' | 'evening'
  main: boolean
  time: string
  window_start: string
  window_end: string
  sun_az: number
  angle: number
  p: number
  index: number
  label: string
  reason: string
  tags: string[]
  climate_normal: number | null
  det: Record<string, { L: number | null; M: number | null; H: number | null; P: number | null; clear: boolean }>
  det_ratio: number | null
  det_n: number
  det_weight: number
  ens_ratio: number | null
  ens_n: number
  ens_by_model: Record<string, { n: number; clear: number; usedTotalCloud: boolean }>
  spread_sd: number
  panorama_prob: number | null
  cloud_sea_prob: number | null
  light_path: { M: number | null; H: number | null; blocked: boolean } | null
}

export interface Current {
  time: string
  temp: number
  rh: number
  cloud: number
  low: number
  mid: number
  high: number
  precip: number
  rain: number
  snowfall: number
  weather_code: number
  wind: number
  is_day: number
  visibility: number
}

export interface Forecast {
  generated_at: string
  models_ok: string[]
  models_failed: string[]
  ensemble_fetched_at: string | null
  site: {
    id: string
    name: string
    lat: number
    lon: number
    elevation: number
    query: { lat: number; lon: number }
    peak_bearing: number
    peak_distance_km: number
  }
  peak: { id: string; name: string; lat: number; lon: number; elevation: number }
  current: Current | null
  sessions: Session[]
  hourly: {
    time: string[]
    primary_model: string
    cloud: (number | null)[]
    low: (number | null)[] | null
    mid: (number | null)[]
    high: (number | null)[]
    precip: (number | null)[]
    snowfall: (number | null)[]
    temp: (number | null)[]
    rh: (number | null)[]
    wind: (number | null)[]
    wind_400hpa: (number | null)[]
    weather_code: (number | null)[]
    models_mid: Record<string, (number | null)[]>
    models_high: Record<string, (number | null)[]>
  }
}

export interface Meta {
  generated_at: string
  last_attempt_at: string
  last_success_at: string
  primary_model: string
  models: { id: string; name: string; kind: string; ok: boolean; error?: string; members?: number; note?: string }[]
  notes: string[]
}

export interface ClimateSlot {
  hour: number
  exposed: number
  panorama: number
  cloud_sea: number
}

export interface ClimateMonth {
  month: number
  n_days: number
  slots: ClimateSlot[]
  main_exposed: number | null
  main_panorama: number | null
  nights: number[]
  yearly: { year: number; exposed: number }[]
  precip_days: number
  snow_days: number
}

export interface Climate {
  site_id: string
  generated_at: string
  years: [number, number]
  main_slot_hour: number
  months: ClimateMonth[]
}
