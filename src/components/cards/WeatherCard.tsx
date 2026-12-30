import React, { useCallback, useEffect, useState } from 'react';
import {
  Cloud,
  CloudFog,
  CloudLightning,
  CloudRain,
  CloudSnow,
  Droplets,
  MapPin,
  RefreshCw,
  Sun,
  Sunrise,
  Sunset,
} from 'lucide-react';
import { extractTimeHHMM, getWeatherMeta } from '../../services/weatherUtils';
import { useApp } from '../../store/AppContext';

function renderWeatherIcon(code: number, sizeClass = 'w-7 h-7'): React.ReactNode {
  if (code === 0) return <Sun className={sizeClass} />;
  if (code <= 3) return <Cloud className={sizeClass} />;
  if (code <= 48) return <CloudFog className={sizeClass} />;
  if (code <= 67 || (code >= 80 && code <= 82)) return <CloudRain className={sizeClass} />;
  if (code <= 77 || (code >= 85 && code <= 86)) return <CloudSnow className={sizeClass} />;
  if (code >= 95) return <CloudLightning className={sizeClass} />;
  return <Cloud className={sizeClass} />;
}

function dayLabel(iso: string, idx: number): string {
  if (idx === 0) return '今天';
  if (idx === 1) return '明天';
  const d = new Date(`${iso}T00:00:00`);
  return ['周日', '周一', '周二', '周三', '周四', '周五', '周六'][d.getDay()] || '后天';
}

export const WeatherCard: React.FC = () => {
  const { state, updateData } = useApp();
  const weather = state.data.weather;
  const [loading, setLoading] = useState(false);
  const [editingCity, setEditingCity] = useState(false);
  const [cityQuery, setCityQuery] = useState('');
  const [errMsg, setErrMsg] = useState('');
  const [showAllDays, setShowAllDays] = useState(false);

  const fetchByCoords = useCallback(
    async (lat: number, lon: number, cityName: string) => {
      setLoading(true);
      setErrMsg('');
      try {
        const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,wind_speed_10m&daily=weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset,precipitation_probability_max&timezone=auto&forecast_days=7`;
        const res = await fetch(url);
        if (!res.ok) throw new Error('天气接口不可用');
        const json = (await res.json()) as {
          current: {
            temperature_2m: number;
            apparent_temperature: number;
            relative_humidity_2m?: number;
            weather_code: number;
            wind_speed_10m: number;
          };
          daily: {
            time: string[];
            weather_code: number[];
            temperature_2m_min: number[];
            temperature_2m_max: number[];
            sunrise?: string[];
            sunset?: string[];
            precipitation_probability_max?: number[];
          };
        };

        const todaySunrise = extractTimeHHMM(json.daily.sunrise?.[0]);
        const todaySunset = extractTimeHHMM(json.daily.sunset?.[0]);

        updateData('weather', {
          city: cityName,
          lat,
          lon,
          temp: Math.round(json.current.temperature_2m),
          apparentTemp: Math.round(json.current.apparent_temperature),
          weatherCode: json.current.weather_code,
          windSpeed: Math.round(json.current.wind_speed_10m),
          humidity:
            typeof json.current.relative_humidity_2m === 'number'
              ? Math.round(json.current.relative_humidity_2m)
              : undefined,
          sunrise: todaySunrise || undefined,
          sunset: todaySunset || undefined,
          daily: json.daily.time.slice(0, 7).map((date, i) => ({
            date,
            code: json.daily.weather_code[i] ?? 0,
            min: Math.round(json.daily.temperature_2m_min[i] ?? 0),
            max: Math.round(json.daily.temperature_2m_max[i] ?? 10),
            precipProb: json.daily.precipitation_probability_max?.[i],
            sunrise: extractTimeHHMM(json.daily.sunrise?.[i]) || undefined,
            sunset: extractTimeHHMM(json.daily.sunset?.[i]) || undefined,
          })),
          updatedAt: Date.now(),
        });
      } catch {
        setErrMsg('离线或网络受限，显示上次缓存');
      } finally {
        setLoading(false);
      }
    },
    [updateData]
  );

  // Auto refresh if stale (> 15 minutes or still on legacy 3-day cache) + 15-minute background refresh
  useEffect(() => {
    const needsUpgrade = weather.daily.length < 7 || !weather.sunrise;
    if (needsUpgrade || Date.now() - weather.updatedAt > 15 * 60 * 1000) {
      void fetchByCoords(weather.lat, weather.lon, weather.city);
    }
    const id = window.setInterval(() => {
      void fetchByCoords(weather.lat, weather.lon, weather.city);
    }, 15 * 60 * 1000);
    return () => window.clearInterval(id);
  }, [weather.lat, weather.lon, weather.city, weather.updatedAt, weather.daily.length, weather.sunrise, fetchByCoords]);

  const handleCitySearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = cityQuery.trim();
    if (!q) return;
    setLoading(true);
    setErrMsg('');
    try {
      const geoRes = await fetch(
        `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=1&language=zh&format=json`
      );
      const geo = (await geoRes.json()) as {
        results?: Array<{ name: string; latitude: number; longitude: number }>;
      };
      if (!geo.results?.length) {
        setErrMsg('未找到该城市，试试输入中文或拼音');
        setLoading(false);
        return;
      }
      const best = geo.results[0];
      setEditingCity(false);
      setCityQuery('');
      await fetchByCoords(best.latitude, best.longitude, best.name);
    } catch {
      setErrMsg('城市搜索失败');
      setLoading(false);
    }
  };

  const meta = getWeatherMeta(weather.weatherCode);
  const visibleDays = showAllDays ? weather.daily : weather.daily.slice(0, 4);
  const allTemps = weather.daily.flatMap((d) => [d.min, d.max]);
  const globalMin = Math.min(...allTemps, 0);
  const globalMax = Math.max(...allTemps, globalMin + 10);

  return (
    <div className="flex flex-col h-full justify-between gap-2 min-h-0">
      {/* City + Refresh */}
      <div className="flex items-center justify-between gap-2">
        {editingCity ? (
          <form onSubmit={handleCitySearch} className="flex items-center gap-1.5 flex-1">
            <input
              autoFocus
              type="text"
              value={cityQuery}
              onChange={(e) => setCityQuery(e.target.value)}
              placeholder="输入城市（如 北京 / 上海）"
              className="flex-1 min-w-0 px-2 py-1 rounded-lg nhp-tile text-xs text-[var(--nhp-text)] outline-none"
            />
            <button
              type="submit"
              className="px-2 py-1 rounded-lg text-[11px] font-semibold cursor-pointer"
              style={{ background: 'var(--nhp-accent)', color: 'var(--nhp-accent-fg)' }}
            >
              切换
            </button>
          </form>
        ) : (
          <button
            type="button"
            onClick={() => setEditingCity(true)}
            className="inline-flex items-center gap-1 text-xs font-medium text-[var(--nhp-text)] hover:text-[var(--nhp-accent)] cursor-pointer"
            title="点击切换城市"
          >
            <MapPin className="w-3.5 h-3.5" style={{ color: 'var(--nhp-accent)' }} />
            <span>{weather.city}</span>
          </button>
        )}

        <div className="flex items-center gap-1.5 shrink-0">
          {weather.sunrise && weather.sunset && (
            <div className="hidden sm:inline-flex items-center gap-1.5 px-2 py-0.5 rounded-lg nhp-tile text-[10px] text-[var(--nhp-muted)] tabular-nums">
              <span className="inline-flex items-center gap-0.5" title="日出">
                <Sunrise className="w-3 h-3 text-amber-500" />
                {weather.sunrise}
              </span>
              <span className="inline-flex items-center gap-0.5" title="日落">
                <Sunset className="w-3 h-3 text-orange-500" />
                {weather.sunset}
              </span>
            </div>
          )}
          <button
            type="button"
            onClick={() => void fetchByCoords(weather.lat, weather.lon, weather.city)}
            className="w-6 h-6 rounded-lg nhp-tile inline-flex items-center justify-center text-[var(--nhp-muted)] hover:text-[var(--nhp-text)] cursor-pointer shrink-0"
            title="立即刷新天气（自动每 15 分钟更新）"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Hero Temperature */}
      <div className="flex items-center justify-between px-1">
        <div>
          <div className="flex items-baseline gap-1.5">
            <span className="text-3xl sm:text-4xl font-bold tabular-nums tracking-tight text-[var(--nhp-text)]">
              {weather.temp}°
            </span>
            <span className="text-sm font-medium text-[var(--nhp-muted)]">{meta.label}</span>
          </div>
          <div className="text-[11px] text-[var(--nhp-muted)] mt-0.5 tabular-nums flex flex-wrap items-center gap-x-2 gap-y-0.5">
            <span>体感 {weather.apparentTemp}°</span>
            <span>风速 {weather.windSpeed} km/h</span>
            {typeof weather.humidity === 'number' && <span>湿度 {weather.humidity}%</span>}
          </div>
        </div>
        <div
          className="w-11 h-11 rounded-2xl flex items-center justify-center shrink-0"
          style={{ background: 'var(--nhp-accent-soft)', color: 'var(--nhp-accent)' }}
        >
          {renderWeatherIcon(weather.weatherCode, 'w-6 h-6')}
        </div>
      </div>

      {/* Sunrise / Sunset mobile strip */}
      {weather.sunrise && weather.sunset && (
        <div className="sm:hidden flex items-center justify-between px-2.5 py-1 rounded-xl nhp-tile text-[10px] text-[var(--nhp-muted)] tabular-nums">
          <span className="inline-flex items-center gap-1">
            <Sunrise className="w-3 h-3 text-amber-500" /> 日出 {weather.sunrise}
          </span>
          <span className="inline-flex items-center gap-1">
            <Sunset className="w-3 h-3 text-orange-500" /> 日落 {weather.sunset}
          </span>
        </div>
      )}

      {errMsg && <div className="text-[10px] text-[var(--nhp-muted)]">{errMsg}</div>}

      {/* 7-Day Forecast Bars */}
      <div className="space-y-1 flex-1 min-h-0 overflow-y-auto nhp-scroll pr-0.5">
        {visibleDays.map((d, idx) => {
          const dMeta = getWeatherMeta(d.code);
          const leftPct = ((d.min - globalMin) / Math.max(1, globalMax - globalMin)) * 100;
          const widthPct = Math.max(
            14,
            ((d.max - d.min) / Math.max(1, globalMax - globalMin)) * 100
          );
          return (
            <div key={d.date} className="nhp-tile rounded-xl px-2 py-1 flex items-center gap-1.5 text-xs">
              <span className="w-8 text-[11px] font-medium text-[var(--nhp-text)] shrink-0">
                {dayLabel(d.date, idx)}
              </span>
              <span className="text-xs shrink-0" title={dMeta.label}>
                {dMeta.emoji}
              </span>
              {typeof d.precipProb === 'number' && d.precipProb >= 20 ? (
                <span className="w-8 text-[10px] text-sky-500 tabular-nums inline-flex items-center shrink-0">
                  <Droplets className="w-2.5 h-2.5 mr-0.5" />
                  {d.precipProb}%
                </span>
              ) : (
                <span className="w-8 shrink-0" />
              )}
              <span className="w-6 text-right text-[11px] tabular-nums text-[var(--nhp-muted)] shrink-0">
                {d.min}°
              </span>
              <div className="flex-1 h-1.5 rounded-full bg-[var(--nhp-card)] relative overflow-hidden min-w-[36px]">
                <div
                  className="absolute top-0 bottom-0 rounded-full"
                  style={{
                    left: `${leftPct}%`,
                    width: `${Math.min(100 - leftPct, widthPct)}%`,
                    background: 'var(--nhp-accent)',
                  }}
                />
              </div>
              <span className="w-6 text-[11px] font-semibold tabular-nums text-[var(--nhp-text)] shrink-0">
                {d.max}°
              </span>
            </div>
          );
        })}
      </div>

      {weather.daily.length > 4 && (
        <button
          type="button"
          onClick={() => setShowAllDays((v) => !v)}
          className="w-full py-1 rounded-lg nhp-tile text-[11px] font-medium text-[var(--nhp-muted)] hover:text-[var(--nhp-accent)] cursor-pointer shrink-0"
        >
          {showAllDays ? '收起 7 日预报' : `展开完整 ${weather.daily.length} 日预报`}
        </button>
      )}
    </div>
  );
};
