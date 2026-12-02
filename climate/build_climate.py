#!/usr/bin/env python3
"""
气候预计算：对每个机位的查询点拉取 2011–2025 年 ERA5（每年一次请求），
按月统计“峰顶露出 / 全景通透 / 云海托峰”概率、“住 N 晚至少一次”概率与年际差异，
输出 public/data/climate/<机位id>.json。只用标准库；原始数据缓存在 climate/.cache/ 便于断点续跑。

用法：python3 climate/build_climate.py [--start 2011] [--end 2025] [--site feilaisi]
"""
import argparse
import json
import math
import os
import sys
import time
import urllib.parse
import urllib.request
from datetime import date, datetime, timedelta, timezone

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CACHE = os.path.join(ROOT, "climate", ".cache")
OUT = os.path.join(ROOT, "public", "data", "climate")
BJ = timezone(timedelta(hours=8))
ARCHIVE = "https://archive-api.open-meteo.com/v1/archive"


def load(p):
    with open(os.path.join(ROOT, p), encoding="utf-8") as f:
        return json.load(f)


# ---------- 太阳位置（NOAA 算法，精度约 1 分钟，用于确定每天的金山时刻） ----------
def sun_position(dt_utc, lat, lon):
    jd = dt_utc.timestamp() / 86400.0 + 2440587.5
    t = (jd - 2451545.0) / 36525.0
    l0 = (280.46646 + t * (36000.76983 + t * 0.0003032)) % 360
    m = 357.52911 + t * (35999.05029 - 0.0001537 * t)
    e = 0.016708634 - t * (0.000042037 + 0.0000001267 * t)
    mr = math.radians(m)
    c = (math.sin(mr) * (1.914602 - t * (0.004817 + 0.000014 * t))
         + math.sin(2 * mr) * (0.019993 - 0.000101 * t) + math.sin(3 * mr) * 0.000289)
    true_long = l0 + c
    omega = 125.04 - 1934.136 * t
    app_long = true_long - 0.00569 - 0.00478 * math.sin(math.radians(omega))
    eps0 = 23 + (26 + (21.448 - t * (46.815 + t * (0.00059 - t * 0.001813))) / 60) / 60
    eps = eps0 + 0.00256 * math.cos(math.radians(omega))
    decl = math.asin(math.sin(math.radians(eps)) * math.sin(math.radians(app_long)))
    y = math.tan(math.radians(eps / 2)) ** 2
    l0r = math.radians(l0)
    eot = 4 * math.degrees(y * math.sin(2 * l0r) - 2 * e * math.sin(mr) + 4 * e * y * math.sin(mr) * math.cos(2 * l0r)
                           - 0.5 * y * y * math.sin(4 * l0r) - 1.25 * e * e * math.sin(2 * mr))
    minutes = dt_utc.hour * 60 + dt_utc.minute + dt_utc.second / 60
    tst = (minutes + eot + 4 * lon) % 1440
    ha = math.radians(tst / 4 - 180)
    latr = math.radians(lat)
    cosz = math.sin(latr) * math.sin(decl) + math.cos(latr) * math.cos(decl) * math.cos(ha)
    zen = math.acos(max(-1, min(1, cosz)))
    alt = 90 - math.degrees(zen)
    az = math.degrees(math.atan2(math.sin(ha), math.cos(ha) * math.sin(latr) - math.tan(decl) * math.cos(latr))) + 180
    return az % 360, alt


def crossing(day, lat, lon, alt_target, rising):
    """北京时间某日，太阳高度穿过 alt_target 的时刻（二分法）"""
    noon = datetime(day.year, day.month, day.day, 13, 0, tzinfo=BJ)
    lo, hi = (noon - timedelta(hours=9), noon) if rising else (noon, noon + timedelta(hours=9))
    f = lambda d: sun_position(d.astimezone(timezone.utc), lat, lon)[1] - alt_target
    if (f(lo) > 0) == (f(hi) > 0):
        return None
    for _ in range(30):
        mid = lo + (hi - lo) / 2
        if (f(mid) > 0) == (f(hi) > 0):
            hi = mid
        else:
            lo = mid
    return lo + (hi - lo) / 2


def bearing(a, b):
    p1, p2 = math.radians(a["lat"]), math.radians(b["lat"])
    dl = math.radians(b["lon"] - a["lon"])
    y = math.sin(dl) * math.cos(p2)
    x = math.cos(p1) * math.sin(p2) - math.sin(p1) * math.cos(p2) * math.cos(dl)
    return (math.degrees(math.atan2(y, x)) + 360) % 360


def angle_between(a, b):
    d = abs(a - b) % 360
    return 360 - d if d > 180 else d


# ---------- 拉取 ----------
def fetch_year(site, year):
    os.makedirs(CACHE, exist_ok=True)
    path = os.path.join(CACHE, f"{site['id']}_{year}.json")
    if os.path.exists(path):
        with open(path, encoding="utf-8") as f:
            return json.load(f)
    q = {
        "latitude": site["query"]["lat"],
        "longitude": site["query"]["lon"],
        "start_date": f"{year}-01-01",
        "end_date": f"{year}-12-31",
        "models": "era5",
        "hourly": "cloud_cover_low,cloud_cover_mid,cloud_cover_high",
        "temporal_resolution": "hourly_3",
        "daily": "precipitation_sum,snowfall_sum,shortwave_radiation_sum",
        "timezone": "Asia/Shanghai",
    }
    url = ARCHIVE + "?" + urllib.parse.urlencode(q)
    for attempt in range(4):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "golden-peak-climate/0.1 (non-commercial)"})
            with urllib.request.urlopen(req, timeout=120) as r:
                data = json.load(r)
            if data.get("error"):
                raise RuntimeError(data.get("reason"))
            with open(path + ".tmp", "w", encoding="utf-8") as f:
                json.dump(data, f)
            os.replace(path + ".tmp", path)
            return data
        except Exception as e:  # noqa: BLE001
            print(f"  {site['id']} {year} 第 {attempt + 1} 次失败：{e}", file=sys.stderr)
            time.sleep(3 * 2 ** attempt)
    raise RuntimeError(f"{site['id']} {year} 拉取失败")


def interp(series, t0, at):
    """3 小时序列线性插值；series 起点 t0（datetime）"""
    x = (at - t0).total_seconds() / 10800
    i = int(math.floor(x))
    if i < 0 or i + 1 >= len(series):
        return None
    a, b = series[i], series[i + 1]
    if a is None or b is None:
        return a if b is None else b
    return a + (b - a) * (x - i)


def build(site, peak, years, params):
    mid_max = params["mid_cloud_max"]
    pano_max = params["panorama_clear_max"] / 100
    sea_low = params["cloud_sea_low_min"]
    alt = site["peak_light_altitude"]
    to_peak = bearing(site, peak)

    slot_acc = {m: {} for m in range(1, 13)}  # month -> hour -> [n, exposed, pano, sea]
    days = []  # (date, exposed, panorama) 按时间顺序
    precip_days = {m: [] for m in range(1, 13)}
    snow_days = {m: [] for m in range(1, 13)}
    main_kinds = {}

    for y in years:
        d = fetch_year(site, y)
        h = d["hourly"]
        t0 = datetime.fromisoformat(h["time"][0]).replace(tzinfo=BJ)
        L, M, H = h["cloud_cover_low"], h["cloud_cover_mid"], h["cloud_cover_high"]
        for i, ts in enumerate(h["time"]):
            m_, l_ = M[i], L[i]
            if m_ is None or l_ is None:
                continue
            dt = datetime.fromisoformat(ts)
            acc = slot_acc[dt.month].setdefault(dt.hour, [0, 0, 0, 0])
            acc[0] += 1
            acc[1] += m_ <= mid_max
            acc[2] += 1 - (1 - l_ / 100) * (1 - m_ / 100) <= pano_max
            acc[3] += m_ <= mid_max and l_ > sea_low
        # 每天主场时刻的露峰情况
        dd = d["daily"]
        per_month_p = {}
        per_month_s = {}
        for j, ds in enumerate(dd["time"]):
            day = date.fromisoformat(ds)
            per_month_p.setdefault(day.month, 0)
            per_month_s.setdefault(day.month, 0)
            if (dd["precipitation_sum"][j] or 0) >= 1:
                per_month_p[day.month] += 1
            if (dd["snowfall_sum"][j] or 0) >= 0.5:
                per_month_s[day.month] += 1
            sessions = []
            for rising in (True, False):
                t = crossing(day, peak["lat"], peak["lon"], alt, rising)
                if t is None:
                    continue
                az, _ = sun_position(t.astimezone(timezone.utc), peak["lat"], peak["lon"])
                sessions.append((angle_between(az, to_peak), t, "morning" if rising else "evening"))
            if not sessions:
                continue
            ang, t, kind = max(sessions)  # 顺光主场：夹角最大的一端
            main_kinds[kind] = main_kinds.get(kind, 0) + 1
            mv, lv = interp(M, t0, t), interp(L, t0, t)
            if mv is None or lv is None:
                continue
            days.append((day, mv <= mid_max, 1 - (1 - lv / 100) * (1 - mv / 100) <= pano_max))
        for m in range(1, 13):
            precip_days[m].append(per_month_p.get(m, 0))
            snow_days[m].append(per_month_s.get(m, 0))

    months = []
    for m in range(1, 13):
        slots = []
        for hour in sorted(slot_acc[m]):
            n, e, p, s = slot_acc[m][hour]
            slots.append({"hour": hour, "exposed": round(e / n, 3), "panorama": round(p / n, 3), "cloud_sea": round(s / n, 3)})
        md = [x for x in days if x[0].month == m]
        exposed = sum(x[1] for x in md) / len(md) if md else None
        pano = sum(x[2] for x in md) / len(md) if md else None
        # 住 N 晚至少一次：从该月每一天出发，连续 N 天里至少一天露峰
        nights = []
        idx = {x[0]: x[1] for x in days}
        for n in range(1, 8):
            hit = tot = 0
            for x in md:
                seq = [idx.get(x[0] + timedelta(days=k)) for k in range(n)]
                if any(v is None for v in seq):
                    continue
                tot += 1
                hit += any(seq)
            nights.append(round(hit / tot, 3) if tot else 0)
        yearly = []
        for y in years:
            yd = [x for x in md if x[0].year == y]
            if yd:
                yearly.append({"year": y, "exposed": round(sum(x[1] for x in yd) / len(yd), 3)})
        months.append({
            "month": m,
            "n_days": len(md),
            "slots": slots,
            "main_exposed": None if exposed is None else round(exposed, 3),
            "main_panorama": None if pano is None else round(pano, 3),
            "nights": nights,
            "yearly": yearly,
            "precip_days": round(sum(precip_days[m]) / len(precip_days[m]), 1),
            "snow_days": round(sum(snow_days[m]) / len(snow_days[m]), 1),
        })
    main_kind = max(main_kinds, key=main_kinds.get) if main_kinds else None
    return {
        "site_id": site["id"],
        "generated_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "years": [years[0], years[-1]],
        "main_kind": main_kind,
        "main_slot_hour": None,
        "thresholds": {"mid_cloud_max": mid_max, "panorama_clear_max": params["panorama_clear_max"], "cloud_sea_low_min": sea_low},
        "months": months,
    }


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--start", type=int, default=2011)
    ap.add_argument("--end", type=int, default=2025)
    ap.add_argument("--site", default=None)
    a = ap.parse_args()
    cfg = load("config/sites.json")
    params = load("config/index-params.json")
    peaks = {p["id"]: p for p in cfg["peaks"]}
    years = list(range(a.start, a.end + 1))
    os.makedirs(OUT, exist_ok=True)
    for site in cfg["sites"]:
        if a.site and site["id"] != a.site:
            continue
        print(f"{site['name']}（{site['id']}）{years[0]}–{years[-1]}")
        out = build(site, peaks[site["peak"]], years, params)
        path = os.path.join(OUT, f"{site['id']}.json")
        with open(path + ".tmp", "w", encoding="utf-8") as f:
            json.dump(out, f, ensure_ascii=False)
        os.replace(path + ".tmp", path)
        dec = out["months"][11]
        print(f"  → {path}  12月金山时段露峰 {dec['main_exposed']}，住 3 晚至少一次 {dec['nights'][2]}")


if __name__ == "__main__":
    main()
