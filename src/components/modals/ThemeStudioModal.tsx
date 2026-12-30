import React from 'react';
import { Check, CloudRain, CloudSnow, CloudSun, Moon, Sparkles, Sun, X } from 'lucide-react';
import { ACCENT_SWATCHES, WALLPAPER_PRESETS } from '../../data/themes';
import { useApp } from '../../store/AppContext';
import type { AmbientEffect, ThemeMode } from '../../types';

interface ThemeStudioModalProps {
  open: boolean;
  onClose: () => void;
}

export const ThemeStudioModal: React.FC<ThemeStudioModalProps> = ({ open, onClose }) => {
  const { state, updateTheme } = useApp();
  const { theme } = state;

  if (!open) return null;

  const modes: Array<{ id: ThemeMode; label: string; desc: string; icon: React.ReactNode }> = [
    { id: 'cream', label: '暖奶油', desc: '温润护眼默认质感', icon: <Sun className="w-4 h-4" /> },
    { id: 'glass', label: '壁纸毛玻璃', desc: '卡片自动联动透光', icon: <Sparkles className="w-4 h-4" /> },
    { id: 'dark', label: '极客深色', desc: '低疲劳暗黑工作台', icon: <Moon className="w-4 h-4" /> },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 backdrop-blur-sm p-3 sm:p-5"
      onClick={onClose}
    >
      <div
        className="nhp-modal w-full max-w-xl max-h-[86vh] rounded-3xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--nhp-border)]">
          <div>
            <h3 className="text-base font-bold text-[var(--nhp-text)]">主题与联动换肤工作室</h3>
            <p className="text-xs text-[var(--nhp-muted)] mt-0.5">
              切换任意皮肤，全部卡片、按钮、频谱与 AI 沙箱卡自动联动同步
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full nhp-tile inline-flex items-center justify-center text-[var(--nhp-muted)] hover:text-[var(--nhp-text)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto nhp-scroll p-5 space-y-5">
          {/* 1. Theme Mode */}
          <div>
            <div className="text-xs font-semibold text-[var(--nhp-text)] mb-2">界面模式</div>
            <div className="grid grid-cols-3 gap-2">
              {modes.map((m) => {
                const active = theme.mode === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      const defaultWp =
                        m.id === 'cream'
                          ? 'warm-cream'
                          : m.id === 'dark'
                            ? 'obsidian-studio'
                            : theme.wallpaperId === 'warm-cream' || theme.wallpaperId === 'obsidian-studio'
                              ? 'ocean-glass'
                              : theme.wallpaperId;
                      updateTheme({ mode: m.id, wallpaperId: defaultWp });
                    }}
                    className="nhp-tile rounded-2xl p-3 text-left cursor-pointer transition-all"
                    style={
                      active
                        ? { boxShadow: 'inset 0 0 0 2px var(--nhp-accent)' }
                        : undefined
                    }
                  >
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--nhp-text)]">
                      <span style={{ color: active ? 'var(--nhp-accent)' : 'var(--nhp-muted)' }}>
                        {m.icon}
                      </span>
                      {m.label}
                    </div>
                    <div className="text-[11px] text-[var(--nhp-muted)] mt-1">{m.desc}</div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 2. Sync Skin Wallpaper Presets */}
          <div>
            <div className="text-xs font-semibold text-[var(--nhp-text)] mb-2">
              官方联动皮肤（一键同步背景、材质与主题色）
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              {WALLPAPER_PRESETS.map((wp) => {
                const active = !theme.customWallpaperUrl && theme.wallpaperId === wp.id;
                return (
                  <button
                    key={wp.id}
                    type="button"
                    onClick={() =>
                      updateTheme({
                        wallpaperId: wp.id,
                        mode: wp.recommendedMode,
                        accent: wp.recommendedAccent,
                        customWallpaperUrl: '',
                      })
                    }
                    className="relative h-20 rounded-2xl overflow-hidden border cursor-pointer text-left p-2.5 flex items-end transition-transform active:scale-95"
                    style={{
                      backgroundColor: wp.backgroundColor,
                      backgroundImage: wp.backgroundCss,
                      borderColor: active ? 'var(--nhp-accent)' : 'var(--nhp-border)',
                      boxShadow: active ? '0 0 0 2px var(--nhp-accent)' : undefined,
                    }}
                  >
                    <span
                      className="text-[11px] font-semibold px-2 py-0.5 rounded-full backdrop-blur-md"
                      style={{
                        background:
                          wp.recommendedMode === 'cream'
                            ? 'rgba(255,255,255,0.85)'
                            : 'rgba(0,0,0,0.42)',
                        color: wp.recommendedMode === 'cream' ? '#292524' : '#ffffff',
                      }}
                    >
                      {wp.name}
                    </span>
                    {active && (
                      <span
                        className="absolute top-2 right-2 w-5 h-5 rounded-full flex items-center justify-center"
                        style={{ background: 'var(--nhp-accent)', color: 'var(--nhp-accent-fg)' }}
                      >
                        <Check className="w-3 h-3 stroke-[3]" />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 3. Custom Wallpaper Image URL */}
          <div className="space-y-1.5">
            <div className="text-xs font-semibold text-[var(--nhp-text)]">自定义高清壁纸链接</div>
            <div className="flex items-center gap-2">
              <input
                type="url"
                value={theme.customWallpaperUrl}
                onChange={(e) =>
                  updateTheme({
                    customWallpaperUrl: e.target.value,
                    mode: e.target.value.trim() ? 'glass' : theme.mode,
                  })
                }
                placeholder="粘贴任意图片 URL（自动切为毛玻璃联动质感）…"
                className="flex-1 px-3 py-2 rounded-xl nhp-tile text-xs text-[var(--nhp-text)] placeholder:text-[var(--nhp-muted)] outline-none"
              />
              {theme.customWallpaperUrl && (
                <button
                  type="button"
                  onClick={() => updateTheme({ customWallpaperUrl: '' })}
                  className="px-3 py-2 rounded-xl nhp-tile text-xs text-[var(--nhp-muted)] cursor-pointer"
                >
                  清除
                </button>
              )}
            </div>
          </div>

          {/* 4. Accent Color */}
          <div>
            <div className="text-xs font-semibold text-[var(--nhp-text)] mb-2">全局强调色</div>
            <div className="flex items-center gap-2.5 flex-wrap">
              {ACCENT_SWATCHES.map((sw) => {
                const active = theme.accent.toLowerCase() === sw.value.toLowerCase();
                return (
                  <button
                    key={sw.value}
                    type="button"
                    onClick={() => updateTheme({ accent: sw.value })}
                    title={sw.name}
                    className="w-8 h-8 rounded-full flex items-center justify-center cursor-pointer transition-transform active:scale-90"
                    style={{
                      background: sw.value,
                      boxShadow: active ? '0 0 0 3px var(--nhp-card), 0 0 0 5px ' + sw.value : undefined,
                    }}
                  >
                    {active && <Check className="w-4 h-4 text-white stroke-[3]" />}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 4.5 Ambient Weather Particles */}
          <div>
            <div className="text-xs font-semibold text-[var(--nhp-text)] mb-2">
              动态天气粒子皮肤（超轻量 Canvas 动效，切后台自动休眠）
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {(
                [
                  { id: 'none', label: '关闭', desc: '纯净静态', icon: <Sun className="w-3.5 h-3.5" /> },
                  { id: 'rain', label: '细雨氛围', desc: '轻柔斜落雨丝', icon: <CloudRain className="w-3.5 h-3.5" /> },
                  { id: 'snow', label: '落雪氛围', desc: '微光飘落雪花', icon: <CloudSnow className="w-3.5 h-3.5" /> },
                  { id: 'auto', label: '跟随实时天气', desc: '有雨下细雨/下雪飘雪', icon: <CloudSun className="w-3.5 h-3.5" /> },
                ] as Array<{ id: AmbientEffect; label: string; desc: string; icon: React.ReactNode }>
              ).map((eff) => {
                const active = (theme.ambientEffect || 'none') === eff.id;
                return (
                  <button
                    key={eff.id}
                    type="button"
                    onClick={() => updateTheme({ ambientEffect: eff.id })}
                    className="nhp-tile rounded-xl p-2.5 text-left cursor-pointer transition-all"
                    style={
                      active
                        ? { boxShadow: 'inset 0 0 0 2px var(--nhp-accent)' }
                        : undefined
                    }
                  >
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--nhp-text)]">
                      <span style={{ color: active ? 'var(--nhp-accent)' : 'var(--nhp-muted)' }}>
                        {eff.icon}
                      </span>
                      {eff.label}
                    </div>
                    <div className="text-[10px] text-[var(--nhp-muted)] mt-0.5 leading-snug">
                      {eff.desc}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 5. Glassmorphism Sliders */}
          {theme.mode === 'glass' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 nhp-tile rounded-2xl p-3.5 text-xs">
              <label className="space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-[var(--nhp-text)] font-medium">毛玻璃模糊度</span>
                  <span className="tabular-nums text-[var(--nhp-muted)]">{theme.glassBlur}px</span>
                </div>
                <input
                  type="range"
                  min={6}
                  max={32}
                  value={theme.glassBlur}
                  onChange={(e) => updateTheme({ glassBlur: Number(e.target.value) })}
                  className="nhp-range w-full cursor-pointer"
                />
              </label>
              <label className="space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-[var(--nhp-text)] font-medium">卡片不透明度</span>
                  <span className="tabular-nums text-[var(--nhp-muted)]">
                    {Math.round(theme.glassOpacity * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={20}
                  max={78}
                  value={Math.round(theme.glassOpacity * 100)}
                  onChange={(e) => updateTheme({ glassOpacity: Number(e.target.value) / 100 })}
                  className="nhp-range w-full cursor-pointer"
                />
              </label>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
