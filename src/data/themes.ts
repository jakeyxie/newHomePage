import type { SearchEngine, ThemeMode } from '../types';

export interface WallpaperPreset {
  id: string;
  name: string;
  recommendedMode: ThemeMode;
  recommendedAccent: string;
  backgroundColor: string;
  backgroundCss: string;
}

export const WALLPAPER_PRESETS: WallpaperPreset[] = [
  {
    id: 'warm-cream',
    name: '官方暖奶油',
    recommendedMode: 'cream',
    recommendedAccent: '#E06D1C',
    backgroundColor: '#FAF7F2',
    backgroundCss:
      'radial-gradient(circle at 12% 10%, rgba(246, 142, 50, 0.08), transparent 36%), radial-gradient(circle at 88% 85%, rgba(224, 109, 28, 0.06), transparent 40%)',
  },
  {
    id: 'obsidian-studio',
    name: '曜石工作台',
    recommendedMode: 'dark',
    recommendedAccent: '#F59E0B',
    backgroundColor: '#131316',
    backgroundCss:
      'radial-gradient(circle at 15% 15%, rgba(245, 158, 11, 0.08), transparent 35%), radial-gradient(circle at 85% 80%, rgba(56, 189, 248, 0.06), transparent 40%)',
  },
  {
    id: 'ocean-glass',
    name: '深海航拍毛玻璃',
    recommendedMode: 'glass',
    recommendedAccent: '#38BDF8',
    backgroundColor: '#0C2340',
    backgroundCss:
      'radial-gradient(circle at 20% 20%, rgba(56, 189, 248, 0.45), transparent 45%), radial-gradient(circle at 82% 28%, rgba(14, 165, 233, 0.35), transparent 40%), linear-gradient(145deg, #0C2340 0%, #123B6D 46%, #0B4F6C 100%)',
  },
  {
    id: 'sunset-dunes',
    name: '暮色沙丘毛玻璃',
    recommendedMode: 'glass',
    recommendedAccent: '#FB923C',
    backgroundColor: '#1F152A',
    backgroundCss:
      'radial-gradient(circle at 75% 18%, rgba(251, 146, 60, 0.5), transparent 42%), radial-gradient(circle at 20% 80%, rgba(190, 24, 93, 0.38), transparent 45%), linear-gradient(145deg, #1F152A 0%, #5B2440 50%, #9A3412 100%)',
  },
  {
    id: 'forest-mist',
    name: '晨雾松林毛玻璃',
    recommendedMode: 'glass',
    recommendedAccent: '#34D399',
    backgroundColor: '#071E1A',
    backgroundCss:
      'radial-gradient(circle at 25% 15%, rgba(52, 211, 153, 0.38), transparent 45%), radial-gradient(circle at 80% 80%, rgba(16, 185, 129, 0.25), transparent 42%), linear-gradient(145deg, #071E1A 0%, #0F3B32 52%, #134E4A 100%)',
  },
  {
    id: 'aurora-indigo',
    name: '极光星云毛玻璃',
    recommendedMode: 'glass',
    recommendedAccent: '#A78BFA',
    backgroundColor: '#111029',
    backgroundCss:
      'radial-gradient(circle at 18% 22%, rgba(167, 139, 250, 0.45), transparent 45%), radial-gradient(circle at 82% 72%, rgba(56, 189, 248, 0.38), transparent 45%), linear-gradient(145deg, #111029 0%, #241C54 50%, #0F294A 100%)',
  },
];

export const ACCENT_SWATCHES = [
  { name: '暖陶橙', value: '#E06D1C' },
  { name: '琥珀金', value: '#F59E0B' },
  { name: '晴空蓝', value: '#2563EB' },
  { name: '极光青', value: '#0EA5E9' },
  { name: '松林绿', value: '#10B981' },
  { name: '暮光紫', value: '#8B5CF6' },
  { name: '珊瑚红', value: '#E11D48' },
];

export const SEARCH_ENGINES: SearchEngine[] = [
  {
    id: 'google',
    name: 'Google',
    shortcut: 'g',
    urlTemplate: 'https://www.google.com/search?q={q}',
    placeholder: '在 Google 搜索，输入网址直达，或按 ⌘K 搜书签与卡片…',
  },
  {
    id: 'baidu',
    name: '百度',
    shortcut: 'bd',
    urlTemplate: 'https://www.baidu.com/s?wd={q}',
    placeholder: '在百度搜索，输入网址直达，或按 ⌘K 搜书签…',
  },
  {
    id: 'github',
    name: 'GitHub',
    shortcut: 'gh',
    urlTemplate: 'https://github.com/search?q={q}',
    placeholder: '搜索 GitHub 仓库、代码或议题…',
  },
  {
    id: 'bilibili',
    name: 'B站',
    shortcut: 'b',
    urlTemplate: 'https://search.bilibili.com/all?keyword={q}',
    placeholder: '在 Bilibili 搜索视频、UP 主或教程…',
  },
  {
    id: 'chatgpt',
    name: 'ChatGPT',
    shortcut: 'ai',
    urlTemplate: 'https://chatgpt.com/?q={q}',
    placeholder: '直接向 ChatGPT 提问…',
  },
  {
    id: 'gemini',
    name: 'Gemini',
    shortcut: 'gm',
    urlTemplate: 'https://gemini.google.com/app?q={q}',
    placeholder: '打开 Google Gemini 提问…',
  },
];
