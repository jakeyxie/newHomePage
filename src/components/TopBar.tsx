import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  Cloud,
  CloudOff,
  Command,
  Focus,
  Gift,
  Loader2,
  Palette,
  Pin,
  Search,
  UserCircle2,
  Volume2,
} from 'lucide-react';
import { SEARCH_ENGINES } from '../data/themes';
import { useApp } from '../store/AppContext';
import { Logo } from './Logo';

interface TopBarProps {
  onOpenPalette: () => void;
  onOpenTheme: () => void;
  onOpenSync: () => void;
  onOpenFloat: () => void;
  onOpenShare: () => void;
}

function isLikelyUrl(input: string): string | null {
  const s = input.trim();
  if (!s || /\s/.test(s)) return null;
  if (/^https?:\/\//i.test(s)) return s;
  if (/^localhost(:\d+)?(\/.*)?$/i.test(s)) return `http://${s}`;
  if (/^[a-zA-Z0-9-]+(\.[a-zA-Z0-9-]+)+(\/.*)?$/.test(s)) return `https://${s}`;
  return null;
}

export const TopBar: React.FC<TopBarProps> = ({
  onOpenPalette,
  onOpenTheme,
  onOpenSync,
  onOpenFloat,
  onOpenShare,
}) => {
  const {
    state,
    authSession,
    setSearchEngineId,
    setZenMode,
    syncStatus,
    syncConfig,
    audioPlaying,
    toggleAudio,
  } = useApp();
  const [query, setQuery] = useState('');
  const [nowText, setNowText] = useState('');

  useEffect(() => {
    const updateClock = () => {
      const d = new Date();
      const wk = ['日', '一', '二', '三', '四', '五', '六'][d.getDay()];
      const hh = String(d.getHours()).padStart(2, '0');
      const mm = String(d.getMinutes()).padStart(2, '0');
      setNowText(`${d.getMonth() + 1}月${d.getDate()}日 周${wk} · ${hh}:${mm}`);
    };
    updateClock();
    const t = window.setInterval(updateClock, 15000);
    return () => window.clearInterval(t);
  }, []);

  const activeEngine =
    SEARCH_ENGINES.find((e) => e.id === state.searchEngineId) || SEARCH_ENGINES[0];

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const raw = query.trim();
    if (!raw) {
      onOpenPalette();
      return;
    }

    // Prefix shortcuts like "/gh react", "/b bilibili", "/ai prompt"
    const prefixMatch = raw.match(/^\/([a-z]+)\s+(.+)$/i);
    if (prefixMatch) {
      const code = prefixMatch[1].toLowerCase();
      const rest = prefixMatch[2].trim();
      const matched = SEARCH_ENGINES.find((eng) => eng.shortcut === code);
      if (matched) {
        window.open(matched.urlTemplate.replace('{q}', encodeURIComponent(rest)), '_self');
        return;
      }
    }

    const directUrl = isLikelyUrl(raw);
    if (directUrl) {
      window.open(directUrl, '_self');
      return;
    }

    const url = activeEngine.urlTemplate.replace('{q}', encodeURIComponent(raw));
    window.open(url, '_self');
  };

  return (
    <header className="w-full max-w-[1340px] mx-auto px-4 sm:px-6 safe-top pt-4 pb-3">
      {/* Top Row: Brand + Quick Utility Pills */}
      <div className="flex items-center justify-between gap-3 mb-4">
        <div className="flex items-center gap-3 min-w-0">
          <Logo size={34} />
          <span className="hidden md:inline-flex items-center text-xs font-medium px-2.5 py-1 rounded-full nhp-tile text-[var(--nhp-muted)] tabular-nums">
            {nowText}
          </span>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {audioPlaying && (
            <button
              type="button"
              onClick={toggleAudio}
              title="点击静音白噪音"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full text-xs font-medium cursor-pointer transition-colors"
              style={{
                background: 'var(--nhp-accent-soft)',
                color: 'var(--nhp-accent)',
              }}
            >
              <Volume2 className="w-3.5 h-3.5 animate-pulse" />
              <span className="hidden sm:inline">声景播放中</span>
            </button>
          )}

          <button
            type="button"
            onClick={onOpenFloat}
            title="电脑桌面悬浮窗挂载（选择卡片置顶）"
            className="hidden sm:inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-full text-xs font-medium nhp-surface text-[var(--nhp-text)] cursor-pointer hover:opacity-90"
          >
            <Pin className="w-3.5 h-3.5" style={{ color: 'var(--nhp-accent)' }} />
            <span>悬浮窗</span>
          </button>

          <button
            type="button"
            onClick={onOpenShare}
            title="一键分享给好友（隐私脱敏模板链接）"
            className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-full text-xs font-medium nhp-surface text-[var(--nhp-text)] cursor-pointer hover:opacity-90"
          >
            <Gift className="w-3.5 h-3.5" style={{ color: 'var(--nhp-accent)' }} />
            <span className="hidden sm:inline">分享</span>
          </button>

          <button
            type="button"
            onClick={() => setZenMode(true)}
            title="进入沉浸专注模式"
            className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-full text-xs font-medium nhp-surface text-[var(--nhp-text)] cursor-pointer hover:opacity-90"
          >
            <Focus className="w-3.5 h-3.5" style={{ color: 'var(--nhp-accent)' }} />
            <span className="hidden sm:inline">专注</span>
          </button>

          <button
            type="button"
            onClick={onOpenSync}
            title={
              authSession
                ? `已登录：${authSession.user.displayName} (${syncStatus.message || '云同步在线'})`
                : syncStatus.message || '登录账号 / 三端云同步设置'
            }
            className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-full text-xs font-medium nhp-surface text-[var(--nhp-text)] cursor-pointer hover:opacity-90"
          >
            {authSession ? (
              <>
                <span
                  className="w-4 h-4 rounded-full inline-flex items-center justify-center text-[10px] font-bold shrink-0"
                  style={{ background: 'var(--nhp-accent)', color: 'var(--nhp-accent-fg)' }}
                >
                  {(authSession.user.displayName || authSession.user.username).slice(0, 1).toUpperCase()}
                </span>
                <span className="hidden sm:inline max-w-[84px] truncate">
                  {authSession.user.displayName}
                </span>
                {syncStatus.state === 'syncing' ? (
                  <Loader2 className="w-3 h-3 animate-spin" style={{ color: 'var(--nhp-accent)' }} />
                ) : (
                  <span
                    className="w-1.5 h-1.5 rounded-full shrink-0"
                    style={{
                      background:
                        syncStatus.state === 'error'
                          ? 'var(--nhp-danger)'
                          : syncStatus.state === 'offline'
                            ? 'var(--nhp-muted)'
                            : 'var(--nhp-success)',
                    }}
                  />
                )}
              </>
            ) : (
              <>
                {syncStatus.state === 'syncing' ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" style={{ color: 'var(--nhp-accent)' }} />
                ) : syncStatus.state === 'offline' || syncStatus.state === 'error' ? (
                  <CloudOff className="w-3.5 h-3.5" style={{ color: 'var(--nhp-danger)' }} />
                ) : syncConfig.provider !== 'none' ? (
                  <Cloud className="w-3.5 h-3.5" style={{ color: 'var(--nhp-success)' }} />
                ) : (
                  <UserCircle2 className="w-3.5 h-3.5" style={{ color: 'var(--nhp-accent)' }} />
                )}
                <span className="hidden sm:inline">
                  {syncConfig.provider === 'none' ? '登录 / 同步' : '已同步'}
                </span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onOpenTheme}
            title="主题与壁纸工作室"
            className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-full text-xs font-medium nhp-surface text-[var(--nhp-text)] cursor-pointer hover:opacity-90"
          >
            <Palette className="w-3.5 h-3.5" style={{ color: 'var(--nhp-accent)' }} />
            <span className="hidden sm:inline">换肤</span>
          </button>
        </div>
      </div>

      {/* Centered Unified Omnibox */}
      <div className="max-w-2xl mx-auto">
        <form
          onSubmit={handleSubmit}
          className="nhp-surface rounded-2xl p-2 sm:p-2.5 transition-shadow focus-within:ring-2"
          style={{ ['--tw-ring-color' as string]: 'var(--nhp-accent-soft)' }}
        >
          <div className="flex items-center gap-2 px-1.5">
            <Search className="w-4 h-4 shrink-0 text-[var(--nhp-muted)]" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={activeEngine.placeholder}
              className="w-full bg-transparent border-0 outline-none text-[14px] sm:text-[15px] text-[var(--nhp-text)] placeholder:text-[var(--nhp-muted)] py-1.5"
              autoComplete="off"
            />
            <button
              type="button"
              onClick={onOpenPalette}
              title="打开全局命令面板 (Ctrl/Cmd + K)"
              className="hidden sm:inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-medium nhp-tile text-[var(--nhp-muted)] hover:text-[var(--nhp-text)] shrink-0 cursor-pointer"
            >
              <Command className="w-3 h-3" />
              <span>K</span>
            </button>
            <button
              type="submit"
              aria-label="执行搜索"
              className="w-8 h-8 rounded-xl inline-flex items-center justify-center shrink-0 cursor-pointer transition-transform active:scale-95"
              style={{
                background: 'var(--nhp-accent)',
                color: 'var(--nhp-accent-fg)',
              }}
            >
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          {/* Search Engine Pills + Quick Tip */}
          <div className="flex items-center justify-between gap-2 mt-2 pt-2 border-t border-[var(--nhp-border)] px-1">
            <div className="flex items-center gap-1 overflow-x-auto nhp-scroll pb-0.5">
              {SEARCH_ENGINES.map((eng) => {
                const active = eng.id === activeEngine.id;
                return (
                  <button
                    key={eng.id}
                    type="button"
                    onClick={() => setSearchEngineId(eng.id)}
                    className="px-2.5 py-1 rounded-lg text-[11px] font-medium whitespace-nowrap cursor-pointer transition-colors"
                    style={
                      active
                        ? { background: 'var(--nhp-accent-soft)', color: 'var(--nhp-accent)' }
                        : { color: 'var(--nhp-muted)' }
                    }
                  >
                    {eng.name}
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              onClick={onOpenPalette}
              className="text-[11px] text-[var(--nhp-muted)] hover:text-[var(--nhp-text)] whitespace-nowrap cursor-pointer shrink-0"
            >
              搜书签 / 快捷指令
            </button>
          </div>
        </form>
      </div>
    </header>
  );
};
