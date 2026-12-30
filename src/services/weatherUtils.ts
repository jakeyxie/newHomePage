export interface WeatherMeta {
  label: string;
  emoji: string;
  kind: 'clear' | 'cloudy' | 'fog' | 'rain' | 'snow' | 'storm';
}

export function getWeatherMeta(code: number): WeatherMeta {
  if (code === 0) return { label: '晴朗', emoji: '☀️', kind: 'clear' };
  if (code === 1) return { label: '晴间多云', emoji: '🌤️', kind: 'clear' };
  if (code <= 3) return { label: '多云', emoji: '⛅', kind: 'cloudy' };
  if (code <= 48) return { label: '雾霾', emoji: '🌫️', kind: 'fog' };
  if (code <= 57) return { label: '毛毛雨', emoji: '🌦️', kind: 'rain' };
  if (code <= 67 || (code >= 80 && code <= 82)) return { label: '阵雨', emoji: '🌧️', kind: 'rain' };
  if (code <= 77 || (code >= 85 && code <= 86)) return { label: '降雪', emoji: '❄️', kind: 'snow' };
  if (code >= 95) return { label: '雷雨', emoji: '⛈️', kind: 'storm' };
  return { label: '阴天', emoji: '☁️', kind: 'cloudy' };
}

export function extractTimeHHMM(isoDateTime?: string): string {
  if (!isoDateTime) return '';
  const match = isoDateTime.match(/T(\d{2}:\d{2})/);
  return match ? match[1] : isoDateTime.slice(0, 5);
}

export function resolveWeatherAmbient(code: number): 'none' | 'rain' | 'snow' {
  const meta = getWeatherMeta(code);
  if (meta.kind === 'rain' || meta.kind === 'storm') return 'rain';
  if (meta.kind === 'snow') return 'snow';
  return 'none';
}
