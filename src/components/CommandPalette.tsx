import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bookmark,
  Cloud,
  ExternalLink,
  Focus,
  Globe,
  LayoutGrid,
  Palette,
  Pin,
  Plus,
  Search,
  Shield,
  X,
} from 'lucide-react';
import { SEARCH_ENGINES } from '../data/themes';
import { getChromeBookmarks, hasChromeBookmarksAPI, type FlatBookmark } from '../services/chromeBookmarks';
import { useApp } from '../store/AppContext';

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  onOpenAddCard: () => void;
  onOpenTheme: () => void;
  onOpenSync: () => void;
}

interface PaletteEntry {
  id: string;
  title: string;
  subtitle: string;
  kind: 'shortcut' | 'bookmark' | 'board' | 'action' | 'search';
  run: () => void;
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  open,
  onClose,
  onOpenAddCard,
  onOpenTheme,
  onOpenSync,
}) => {
  const {
    state,
    setActiveBoardId,
    setZenMode,
    privacyMode,
    togglePrivacyMode,
    floatIslandInPiP,
  } = useApp();
  const [query, setQuery] = useState('');
  const [bookmarks, setBookmarks] = useState<FlatBookmark[]>([]);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setSelectedIndex(0);
    window.setTimeout(() => inputRef.current?.focus(), 30);

    if (hasChromeBookmarksAPI()) {
      getChromeBookmarks().then(setBookmarks);
    }
  }, [open]);

  const entries = useMemo<PaletteEntry[]>(() => {
    const q = query.trim().toLowerCase();
    const list: PaletteEntry[] = [];

    // 1. Cloud shortcuts (available on Chrome + iPhone + iPad)
    for (const s of state.data.shortcuts) {
      if (!q || s.title.toLowerCase().includes(q) || s.url.toLowerCase().includes(q) || s.group.toLowerCase().includes(q)) {
        list.push({
          id: `sc-${s.id}`,
          title: s.title,
          subtitle: `云端快捷网址 · ${s.group} · ${s.url.replace(/^https?:\/\//, '')}`,
          kind: 'shortcut',
          run: () => {
            window.open(s.url, '_blank', 'noopener,noreferrer');
            onClose();
          },
        });
      }
    }

    // 2. Chrome native bookmarks (Desktop Chrome Extension only)
    let bmCount = 0;
    for (const bm of bookmarks) {
      if (bmCount >= 20) break;
      if (!q || bm.title.toLowerCase().includes(q) || bm.url.toLowerCase().includes(q)) {
        bmCount++;
        list.push({
          id: `bm-${bm.id}`,
          title: bm.title,
          subtitle: `Chrome 书签 · ${bm.folder} · ${bm.url.replace(/^https?:\/\//, '').slice(0, 48)}`,
          kind: 'bookmark',
          run: () => {
            window.open(bm.url, '_self');
            onClose();
          },
        });
      }
    }

    // 3. Boards
    for (const b of state.boards) {
      if (!q || b.name.toLowerCase().includes(q) || '看板'.includes(q)) {
        list.push({
          id: `board-${b.id}`,
          title: `切换到看板：${b.name}`,
          subtitle: `${b.cards.length} 张卡片`,
          kind: 'board',
          run: () => {
            setActiveBoardId(b.id);
            onClose();
          },
        });
      }
    }

    // 4. Built-in Quick Actions
    const actions: PaletteEntry[] = [
      {
        id: 'act-privacy',
        title: privacyMode ? '关闭演示保护模式（恢复显示卡片）' : '开启演示保护模式（一键模糊隐私卡片）',
        subtitle: '投屏 / 分享桌面时自动遮罩待办、便签、订阅账单与 AI 额度（快捷键 Alt+P）',
        kind: 'action',
        run: () => {
          togglePrivacyMode();
          onClose();
        },
      },
      {
        id: 'act-island',
        title: '弹出桌面置顶灵动岛 (Always-on-Top)',
        subtitle: '横向胶囊悬浮在所有桌面窗口最上方，随时控制番茄钟、喝水与暂存条',
        kind: 'action',
        run: () => {
          onClose();
          void floatIslandInPiP();
        },
      },
      {
        id: 'act-zen',
        title: '进入沉浸专注模式 (Zen Mode)',
        subtitle: '隐藏杂项卡片，仅留时钟、白噪音与首要任务',
        kind: 'action',
        run: () => {
          setZenMode(true);
          onClose();
        },
      },
      {
        id: 'act-add',
        title: '添加新卡片 / 打开 AI 卡片工坊',
        subtitle: '浏览官方效率小组件或用 AI 一句话生成新卡片',
        kind: 'action',
        run: () => {
          onClose();
          onOpenAddCard();
        },
      },
      {
        id: 'act-theme',
        title: '打开主题与壁纸换肤工作室',
        subtitle: '切换暖奶油 / 深色 / 毛玻璃主题与强调色',
        kind: 'action',
        run: () => {
          onClose();
          onOpenTheme();
        },
      },
      {
        id: 'act-sync',
        title: '云同步与三端备份设置',
        subtitle: '配置 Cloudflare Pages + KV / Supabase / JSON 备份',
        kind: 'action',
        run: () => {
          onClose();
          onOpenSync();
        },
      },
    ];

    for (const a of actions) {
      if (!q || a.title.toLowerCase().includes(q) || a.subtitle.toLowerCase().includes(q)) {
        list.push(a);
      }
    }

    // 5. Fallback web search with current engine
    if (q) {
      const engine = SEARCH_ENGINES.find((e) => e.id === state.searchEngineId) || SEARCH_ENGINES[0];
      list.push({
        id: 'act-web-search',
        title: `使用 ${engine.name} 搜索 “${query.trim()}”`,
        subtitle: engine.urlTemplate.replace('{q}', query.trim()),
        kind: 'search',
        run: () => {
          window.open(engine.urlTemplate.replace('{q}', encodeURIComponent(query.trim())), '_self');
          onClose();
        },
      });
    }

    return list.slice(0, 28);
  }, [
    query,
    state.data.shortcuts,
    state.boards,
    state.searchEngineId,
    bookmarks,
    setActiveBoardId,
    setZenMode,
    privacyMode,
    togglePrivacyMode,
    floatIslandInPiP,
    onClose,
    onOpenAddCard,
    onOpenTheme,
    onOpenSync,
  ]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  if (!open) return null;

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex((i) => Math.min(entries.length - 1, i + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((i) => Math.max(0, i - 1));
    } else if (e.key === 'Enter' && entries[selectedIndex]) {
      e.preventDefault();
      entries[selectedIndex].run();
    }
  };

  const renderIcon = (kind: PaletteEntry['kind'], id: string) => {
    if (kind === 'bookmark') return <Bookmark className="w-4 h-4 text-[var(--nhp-accent)]" />;
    if (kind === 'shortcut') return <Globe className="w-4 h-4 text-[var(--nhp-accent)]" />;
    if (kind === 'board') return <LayoutGrid className="w-4 h-4 text-[var(--nhp-muted)]" />;
    if (id === 'act-privacy') return <Shield className="w-4 h-4 text-[var(--nhp-accent)]" />;
    if (id === 'act-island') return <Pin className="w-4 h-4 text-[var(--nhp-accent)]" />;
    if (id === 'act-zen') return <Focus className="w-4 h-4 text-[var(--nhp-accent)]" />;
    if (id === 'act-add') return <Plus className="w-4 h-4 text-[var(--nhp-accent)]" />;
    if (id === 'act-theme') return <Palette className="w-4 h-4 text-[var(--nhp-accent)]" />;
    if (id === 'act-sync') return <Cloud className="w-4 h-4 text-[var(--nhp-accent)]" />;
    return <Search className="w-4 h-4 text-[var(--nhp-muted)]" />;
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/45 backdrop-blur-sm p-4 pt-[10vh]"
      onClick={onClose}
    >
      <div
        className="nhp-modal w-full max-w-xl rounded-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={handleKeyDown}
      >
        <div className="flex items-center gap-2.5 px-4 py-3 border-b border-[var(--nhp-border)]">
          <Search className="w-4 h-4 text-[var(--nhp-muted)] shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={
              hasChromeBookmarksAPI()
                ? '搜 Chrome 书签、云端快捷网址、看板或快捷操作…'
                : '搜云端快捷网址、看板或快捷操作…'
            }
            className="w-full bg-transparent border-0 outline-none text-sm text-[var(--nhp-text)] placeholder:text-[var(--nhp-muted)]"
          />
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg nhp-tile text-[var(--nhp-muted)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="max-h-[55vh] overflow-y-auto nhp-scroll p-2 space-y-0.5">
          {entries.length === 0 ? (
            <div className="py-10 text-center text-xs text-[var(--nhp-muted)]">没有匹配项</div>
          ) : (
            entries.map((entry, idx) => {
              const active = idx === selectedIndex;
              return (
                <button
                  key={entry.id}
                  type="button"
                  onMouseEnter={() => setSelectedIndex(idx)}
                  onClick={entry.run}
                  className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-left cursor-pointer transition-colors"
                  style={active ? { background: 'var(--nhp-tile)' } : undefined}
                >
                  <div className="w-7 h-7 rounded-lg nhp-tile flex items-center justify-center shrink-0">
                    {renderIcon(entry.kind, entry.id)}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-medium text-[var(--nhp-text)] truncate">
                      {entry.title}
                    </div>
                    <div className="text-[11px] text-[var(--nhp-muted)] truncate">
                      {entry.subtitle}
                    </div>
                  </div>
                  {(entry.kind === 'bookmark' || entry.kind === 'shortcut') && (
                    <ExternalLink className="w-3.5 h-3.5 text-[var(--nhp-muted)] shrink-0" />
                  )}
                </button>
              );
            })
          )}
        </div>

        <div className="flex items-center justify-between px-4 py-2 border-t border-[var(--nhp-border)] text-[11px] text-[var(--nhp-muted)]">
          <span>
            {hasChromeBookmarksAPI()
              ? `已索引 ${bookmarks.length} 条 Chrome 书签 + ${state.data.shortcuts.length} 条云端网址`
              : `已索引 ${state.data.shortcuts.length} 条三端云快捷网址`}
          </span>
          <span className="hidden sm:inline">↑↓ 选择 · Enter 打开 · Esc 关闭</span>
        </div>
      </div>
    </div>
  );
};
