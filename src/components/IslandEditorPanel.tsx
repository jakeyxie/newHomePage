import React, { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  LayoutGrid,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  Trash2,
} from 'lucide-react';
import {
  ALL_ISLAND_PILLS,
  DEFAULT_ISLAND_CONFIG,
} from '../services/islandMetrics';
import { useApp } from '../store/AppContext';
import type { IslandPillWidgetId } from '../types';
import { renderCardContent } from './cards/CardRegistry';

interface IslandEditorPanelProps {
  /** Compact dark styling when embedded inline inside Desktop/PiP Dynamic Island */
  darkSurface?: boolean;
  onDone?: () => void;
}

export const IslandEditorPanel: React.FC<IslandEditorPanelProps> = ({
  darkSurface = false,
  onDone,
}) => {
  const { state, updateData } = useApp();
  const [tab, setTab] = useState<'pills' | 'cards'>('pills');

  const config = state.data.island || DEFAULT_ISLAND_CONFIG;
  const activePills = config.pills;
  const mountedIds = config.mountedCardIds;

  const allCards = useMemo(
    () =>
      state.boards.flatMap((board) =>
        board.cards.map((card) => ({
          card,
          boardName: board.name,
          meta: renderCardContent(card),
        }))
      ),
    [state.boards]
  );

  const cardById = useMemo(() => new Map(allCards.map((x) => [x.card.id, x])), [allCards]);

  const mountedResolved = useMemo(
    () => mountedIds.map((id) => cardById.get(id)).filter((x): x is NonNullable<typeof x> => Boolean(x)),
    [mountedIds, cardById]
  );

  const setPills = (next: IslandPillWidgetId[]) => {
    const safe: IslandPillWidgetId[] = next.length > 0 ? next : ['clock'];
    updateData('island', (prev) => ({
      ...(prev || DEFAULT_ISLAND_CONFIG),
      pills: safe,
    }));
  };

  const togglePill = (id: IslandPillWidgetId) => {
    if (activePills.includes(id)) {
      if (activePills.length <= 1) return; // keep at least 1 pill on the capsule
      setPills(activePills.filter((p) => p !== id));
    } else {
      setPills([...activePills, id]);
    }
  };

  const movePill = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= activePills.length) return;
    const next = [...activePills];
    [next[idx], next[target]] = [next[target], next[idx]];
    setPills(next);
  };

  const setMountedIds = (next: string[]) => {
    updateData('island', (prev) => ({
      ...(prev || DEFAULT_ISLAND_CONFIG),
      mountedCardIds: next,
    }));
  };

  const toggleMountCard = (cardId: string) => {
    if (mountedIds.includes(cardId)) {
      setMountedIds(mountedIds.filter((id) => id !== cardId));
    } else {
      setMountedIds([...mountedIds, cardId]);
    }
  };

  const moveMountedCard = (idx: number, dir: -1 | 1) => {
    const ids = mountedResolved.map((x) => x.card.id);
    const target = idx + dir;
    if (target < 0 || target >= ids.length) return;
    [ids[idx], ids[target]] = [ids[target], ids[idx]];
    setMountedIds(ids);
  };

  const resetDefaults = () => {
    const validDefaults = DEFAULT_ISLAND_CONFIG.mountedCardIds.filter((id) => cardById.has(id));
    updateData('island', {
      pills: [...DEFAULT_ISLAND_CONFIG.pills],
      mountedCardIds:
        validDefaults.length > 0 ? validDefaults : allCards.slice(0, 4).map((x) => x.card.id),
    });
  };

  const tileCls = darkSurface
    ? 'bg-white/[0.07] hover:bg-white/[0.11] text-white'
    : 'nhp-tile text-[var(--nhp-text)]';
  const mutedCls = darkSurface ? 'text-white/60' : 'text-[var(--nhp-muted)]';
  const borderCls = darkSurface ? 'border-white/10' : 'border-[var(--nhp-border)]';

  const pillMetaMap = useMemo(() => new Map(ALL_ISLAND_PILLS.map((m) => [m.id, m])), []);
  const inactivePills = ALL_ISLAND_PILLS.filter((m) => !activePills.includes(m.id));

  return (
    <div className="flex flex-col h-full min-h-0 gap-3">
      {/* Mode Tabs + Reset */}
      <div className="flex items-center justify-between gap-2 shrink-0">
        <div
          className={`flex items-center gap-1 p-1 rounded-xl text-xs ${
            darkSurface ? 'bg-white/[0.07]' : 'nhp-tile'
          }`}
        >
          <button
            type="button"
            onClick={() => setTab('pills')}
            className="px-2.5 py-1 rounded-lg font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            style={
              tab === 'pills'
                ? { background: 'var(--nhp-accent)', color: 'var(--nhp-accent-fg)' }
                : { color: darkSurface ? 'rgba(255,255,255,0.72)' : 'var(--nhp-muted)' }
            }
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            收起态胶囊 ({activePills.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('cards')}
            className="px-2.5 py-1 rounded-lg font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            style={
              tab === 'cards'
                ? { background: 'var(--nhp-accent)', color: 'var(--nhp-accent-fg)' }
                : { color: darkSurface ? 'rgba(255,255,255,0.72)' : 'var(--nhp-muted)' }
            }
          >
            <LayoutGrid className="w-3.5 h-3.5" />
            展开态卡片 ({mountedResolved.length})
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={resetDefaults}
            className={`px-2 py-1 rounded-lg text-[11px] inline-flex items-center gap-1 cursor-pointer ${tileCls}`}
            title="恢复默认灵动岛配置"
          >
            <RotateCcw className="w-3 h-3" /> 恢复默认
          </button>
          {onDone && (
            <button
              type="button"
              onClick={onDone}
              className="px-3 py-1 rounded-lg text-[11px] font-semibold cursor-pointer"
              style={{ background: 'var(--nhp-accent)', color: 'var(--nhp-accent-fg)' }}
            >
              完成
            </button>
          )}
        </div>
      </div>

      {/* Scrollable Editor Body */}
      <div className="flex-1 min-h-0 overflow-y-auto nhp-scroll space-y-3 pr-0.5">
        {tab === 'pills' ? (
          <>
            <div className="space-y-1.5">
              <div className={`text-[11px] font-semibold ${mutedCls}`}>
                已启用微件（从左到右显示，支持 ↑↓ 调顺序）
              </div>
              {activePills.map((id, idx) => {
                const meta = pillMetaMap.get(id);
                if (!meta) return null;
                return (
                  <div
                    key={id}
                    className={`rounded-xl px-3 py-2 flex items-center justify-between gap-2 ${tileCls}`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="text-sm shrink-0">{meta.emoji}</span>
                      <div className="min-w-0">
                        <div className="text-xs font-semibold truncate">{meta.label}</div>
                        <div className={`text-[10px] truncate ${mutedCls}`}>{meta.desc}</div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => movePill(idx, -1)}
                        className="w-6 h-6 rounded-lg bg-black/10 hover:bg-black/20 inline-flex items-center justify-center disabled:opacity-30 cursor-pointer"
                        title="前移"
                      >
                        <ArrowUp className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === activePills.length - 1}
                        onClick={() => movePill(idx, 1)}
                        className="w-6 h-6 rounded-lg bg-black/10 hover:bg-black/20 inline-flex items-center justify-center disabled:opacity-30 cursor-pointer"
                        title="后移"
                      >
                        <ArrowDown className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        disabled={activePills.length <= 1}
                        onClick={() => togglePill(id)}
                        className="w-6 h-6 rounded-lg bg-black/10 hover:bg-red-500/25 inline-flex items-center justify-center disabled:opacity-30 cursor-pointer"
                        style={{ color: 'var(--nhp-danger)' }}
                        title="从胶囊移除"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {inactivePills.length > 0 && (
              <div className={`pt-2 border-t ${borderCls} space-y-1.5`}>
                <div className={`text-[11px] font-semibold ${mutedCls}`}>可添加的更多胶囊微件</div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                  {inactivePills.map((meta) => (
                    <button
                      key={meta.id}
                      type="button"
                      onClick={() => togglePill(meta.id)}
                      className={`rounded-xl px-2.5 py-2 flex items-center justify-between gap-2 text-left cursor-pointer ${tileCls}`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="text-sm shrink-0">{meta.emoji}</span>
                        <div className="min-w-0">
                          <div className="text-xs font-semibold truncate">{meta.label}</div>
                          <div className={`text-[10px] truncate ${mutedCls}`}>{meta.desc}</div>
                        </div>
                      </div>
                      <Plus className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--nhp-accent)' }} />
                    </button>
                  ))}
                </div>
              </div>
            )}
          </>
        ) : (
          <>
            {/* Mounted Cards Ordering */}
            <div className="space-y-1.5">
              <div className={`text-[11px] font-semibold ${mutedCls}`}>
                已挂载到展开面板的卡片标签（支持 ↑↓ 排序，包含你的 AI 自定义卡片）
              </div>
              {mountedResolved.length === 0 ? (
                <div className={`rounded-xl p-4 text-center text-xs ${tileCls} ${mutedCls}`}>
                  尚未挂载卡片，请从下方看板中选择你想在灵动岛快速展开的卡片
                </div>
              ) : (
                mountedResolved.map((entry, idx) => (
                  <div
                    key={entry.card.id}
                    className={`rounded-xl px-3 py-2 flex items-center justify-between gap-2 ${tileCls}`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-6 h-6 rounded-lg flex items-center justify-center shrink-0"
                        style={{ background: 'var(--nhp-accent-soft)', color: 'var(--nhp-accent)' }}
                      >
                        {entry.meta.icon}
                      </span>
                      <div className="min-w-0">
                        <div className="text-xs font-semibold truncate">
                          {entry.card.title || entry.meta.title}
                        </div>
                        <div className={`text-[10px] truncate ${mutedCls}`}>{entry.boardName}</div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => moveMountedCard(idx, -1)}
                        className="w-6 h-6 rounded-lg bg-black/10 hover:bg-black/20 inline-flex items-center justify-center disabled:opacity-30 cursor-pointer"
                        title="前移"
                      >
                        <ArrowUp className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === mountedResolved.length - 1}
                        onClick={() => moveMountedCard(idx, 1)}
                        className="w-6 h-6 rounded-lg bg-black/10 hover:bg-black/20 inline-flex items-center justify-center disabled:opacity-30 cursor-pointer"
                        title="后移"
                      >
                        <ArrowDown className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleMountCard(entry.card.id)}
                        className="w-6 h-6 rounded-lg bg-black/10 hover:bg-red-500/25 inline-flex items-center justify-center cursor-pointer"
                        style={{ color: 'var(--nhp-danger)' }}
                        title="移出灵动岛"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* All Available Board Cards */}
            <div className={`pt-2 border-t ${borderCls} space-y-2.5`}>
              <div className={`text-[11px] font-semibold ${mutedCls}`}>
                勾选你看板中的任意卡片挂载进灵动岛
              </div>
              {state.boards.map((board) => (
                <div key={board.id} className="space-y-1.5">
                  <div className={`text-[10px] font-semibold uppercase tracking-wide ${mutedCls}`}>
                    {board.name}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                    {board.cards.map((card) => {
                      const rendered = renderCardContent(card);
                      const checked = mountedIds.includes(card.id);
                      return (
                        <button
                          key={card.id}
                          type="button"
                          onClick={() => toggleMountCard(card.id)}
                          className={`rounded-xl px-2.5 py-2 flex items-center justify-between gap-2 text-left cursor-pointer transition-all ${tileCls}`}
                          style={
                            checked
                              ? { boxShadow: 'inset 0 0 0 1.5px var(--nhp-accent)' }
                              : undefined
                          }
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className="w-5 h-5 rounded-md flex items-center justify-center shrink-0"
                              style={{ background: 'var(--nhp-accent-soft)', color: 'var(--nhp-accent)' }}
                            >
                              {rendered.icon}
                            </span>
                            <span className="text-xs font-medium truncate">
                              {card.title || rendered.title}
                            </span>
                          </div>
                          <span
                            className="w-4 h-4 rounded flex items-center justify-center shrink-0"
                            style={
                              checked
                                ? { background: 'var(--nhp-accent)', color: 'var(--nhp-accent-fg)' }
                                : { border: '1px solid currentColor', opacity: 0.45 }
                            }
                          >
                            {checked && <Check className="w-3 h-3 stroke-[3]" />}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </div>

      <div className={`text-[10px] text-center shrink-0 ${mutedCls}`}>
        自定义配置自动存入账号云同步 · Windows 桌面灵动岛 / Chrome / iPhone / iPad 四端共享
      </div>
    </div>
  );
};
