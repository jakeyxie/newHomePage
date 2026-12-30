import React, { useState } from 'react';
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
  Shield,
  ShieldOff,
  UserCircle2,
} from 'lucide-react';
import { SEARCH_ENGINES } from '../data/themes';
import { useApp } from '../store/AppContext';
import { DynamicIslandBar } from './DynamicIslandBar';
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
    privacyMode,
    togglePrivacyMode,
    syncStatus,
    syncConfig,
  } = useApp();
  const [query, setQuery] = useState('');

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
      {/* Top Row: Brand + Centered Dynamic Island + Quick Utility Pills */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 mb-4">
        <div className="flex items-center gap-3 min-w-0 order-1">
          <Logo size={34} />
        </div>

        {/* Center Dynamic Island Capsule (always centered on its own row below 2xl so even 10 pills never push off-edge) */}
        <div className="w-full 2xl:w-auto flex justify-center order-3 2xl:order-2">
          <DynamicIslandBar />
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 order-2 2xl:order-3">
          <button
            type="button"
            onClick={togglePrivacyMode}
            title={privacyMode ? '关闭演示保护模式 (Alt+P)' : '开启演示保护模式：一键模糊隐私卡片 (Alt+P)'}
            className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-full text-xs font-medium cursor-pointer transition-colors"
            style={
              privacyMode
                ? { background: 'var(--nhp-accent)', color: 'var(--nhp-accent-fg)' }
                : undefined
            }
          >
            <span
              className={
                privacyMode
                  ? 'inline-flex items-center gap-1.5'
                  : 'inline-flex items-center gap-1.5 nhp-surface px-2.5 sm:px-3 py-1.5 -mx-2.5 sm:-mx-3 -my-1.5 rounded-full text-[var(--nhp-text)] hover:opacity-90'
              }
            >
              {privacyMode ? (
                <Shield className="w-3.5 h-3.5" />
              ) : (
                <ShieldOff className="w-3.5 h-3.5" style={{ color: 'var(--nhp-accent)' }} />
              )}
              <span className="hidden sm:inline">{privacyMode ? '演示保护中' : '演示保护'}</span>
            </span>
          </button>

          <button
            type="button"
            onClick={onOpenFloat}
            title="电脑桌面悬浮窗 / 置顶灵动岛挂载"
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
