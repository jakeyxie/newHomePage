import React, { useCallback, useEffect, useState } from 'react';
import { Cloud, CloudFog, CloudLightning, CloudRain, CloudSnow, MapPin, RefreshCw, Sun } from 'lucide-react';
import { useApp } from '../../store/AppContext';

function describeWeatherCode(code: number): { label: string; icon: React.ReactNode } {
  if (code === 0) return { label: '晴朗', icon: <Sun className="w-7 h-7" /> };
  if (code <= 3) return { label: '多云', icon: <Cloud className="w-7 h-7" /> };
  if (code <= 48) return { label: '雾霾', icon: <CloudFog className="w-7 h-7" /> };
  if (code <= 67 || (code >= 80 && code <= 82)) return { label: '小雨', icon: <CloudRain className="w-7 h-7" /> };
  if (code <= 77 || (code >= 85 && code <= 86)) return { label: '降雪', icon: <CloudSnow className="w-7 h-7" /> };
  if (code >= 95) return { label: '雷雨', icon: <CloudLightning className="w-7 h-7" /> };
  return { label: '阴天', icon: <Cloud className="w-7 h-7" /> };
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

  const fetchByCoords = useCallback(
    async (lat: number, lon: number, cityName: string) => {
      setLoading(true);
      setErrMsg('');
      try {
        const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,apparent_temperature,weather_code,wind_speed_10m&daily=weather_code,temperature_2m_max,temperature_2m_min&timezone=auto&forecast_days=3`;
        const res = await fetch(url);
        if (!res.ok) throw new Error('天气接口不可用');
        const json = (await res.json()) as {
          current: {
            temperature_2m: number;
            apparent_temperature: number;
            weather_code: number;
            wind_speed_10m: number;
          };
          daily: {
            time: string[];
            weather_code: number[];
            temperature_2m_min: number[];
            temperature_2m_max: number[];
          };
        };

        updateData('weather', {
          city: cityName,
          lat,
          lon,
          temp: Math.round(json.current.temperature_2m),
          apparentTemp: Math.round(json.current.apparent_temperature),
          weatherCode: json.current.weather_code,
          windSpeed: Math.round(json.current.wind_speed_10m),
          daily: json.daily.time.slice(0, 3).map((date, i) => ({
            date,
            code: json.daily.weather_code[i] ?? 0,
            min: Math.round(json.daily.temperature_2m_min[i] ?? 0),
            max: Math.round(json.daily.temperature_2m_max[i] ?? 10),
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

  // Auto refresh if stale (> 30 minutes) AND periodic 30-minute background refresh
  useEffect(() => {
    if (Date.now() - weather.updatedAt > 30 * 60 * 1000) {
      void fetchByCoords(weather.lat, weather.lon, weather.city);
    }
    const id = window.setInterval(() => {
      void fetchByCoords(weather.lat, weather.lon, weather.city);
    }, 30 * 60 * 1000);
    return () => window.clearInterval(id);
  }, [weather.lat, weather.lon, weather.city, weather.updatedAt, fetchByCoords]);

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

  const info = describeWeatherCode(weather.weatherCode);
  const allTemps = weather.daily.flatMap((d) => [d.min, d.max]);
  const globalMin = Math.min(...allTemps, 0);
  const globalMax = Math.max(...allTemps, globalMin + 10);

  return (
    <div className="flex flex-col h-full justify-between gap-2.5">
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

        <button
          type="button"
          onClick={() => void fetchByCoords(weather.lat, weather.lon, weather.city)}
          className="w-6 h-6 rounded-lg nhp-tile inline-flex items-center justify-center text-[var(--nhp-muted)] hover:text-[var(--nhp-text)] cursor-pointer shrink-0"
          title="刷新天气"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {/* Hero Temperature */}
      <div className="flex items-center justify-between px-1">
        <div>
          <div className="flex items-baseline gap-1.5">
            <span className="text-4xl font-bold tabular-nums tracking-tight text-[var(--nhp-text)]">
              {weather.temp}°
            </span>
            <span className="text-sm font-medium text-[var(--nhp-muted)]">{info.label}</span>
          </div>
          <div className="text-[11px] text-[var(--nhp-muted)] mt-0.5 tabular-nums">
            体感 {weather.apparentTemp}° · 风速 {weather.windSpeed} km/h
          </div>
        </div>
        <div
          className="w-12 h-12 rounded-2xl flex items-center justify-center"
          style={{ background: 'var(--nhp-accent-soft)', color: 'var(--nhp-accent)' }}
        >
          {info.icon}
        </div>
      </div>

      {errMsg && <div className="text-[10px] text-[var(--nhp-muted)]">{errMsg}</div>}

      {/* 3-Day Temperature Range Bars */}
      <div className="space-y-1.5">
        {weather.daily.map((d, idx) => {
          const leftPct = ((d.min - globalMin) / Math.max(1, globalMax - globalMin)) * 100;
          const widthPct = Math.max(
            14,
            ((d.max - d.min) / Math.max(1, globalMax - globalMin)) * 100
          );
          return (
            <div key={d.date} className="nhp-tile rounded-xl px-2.5 py-1.5 flex items-center gap-2 text-xs">
              <span className="w-9 text-[11px] font-medium text-[var(--nhp-text)]">
                {dayLabel(d.date, idx)}
              </span>
              <span className="w-7 text-right text-[11px] tabular-nums text-[var(--nhp-muted)]">
                {d.min}°
              </span>
              <div className="flex-1 h-1.5 rounded-full bg-[var(--nhp-card)] relative overflow-hidden">
                <div
                  className="absolute top-0 bottom-0 rounded-full"
                  style={{
                    left: `${leftPct}%`,
                    width: `${Math.min(100 - leftPct, widthPct)}%`,
                    background: 'var(--nhp-accent)',
                  }}
                />
              </div>
              <span className="w-7 text-[11px] font-semibold tabular-nums text-[var(--nhp-text)]">
                {d.max}°
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
};
