import React, { useEffect, useState } from 'react';
import { AppWindow, Check, Pin, Sparkles, X } from 'lucide-react';
import { useApp } from '../../store/AppContext';
import { renderCardContent } from '../cards/CardRegistry';
import { supportsDocumentPiP } from '../PiPPortalHost';

interface FloatLauncherModalProps {
  open: boolean;
  onClose: () => void;
}

export const FloatLauncherModal: React.FC<FloatLauncherModalProps> = ({ open, onClose }) => {
  const {
    state,
    activeBoard,
    floatCardsInPiP,
    floatIslandInPiP,
    openMiniFloatWindow,
    openMiniIslandWindow,
  } = useApp();
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  useEffect(() => {
    if (!open) return;
    // Default pick Pomodoro + Agenda if present
    const defaults = activeBoard.cards
      .filter((c) => c.type === 'sound-pomodoro' || c.type === 'daily-agenda')
      .map((c) => c.id);
    setSelectedIds(defaults.length > 0 ? defaults : activeBoard.cards.slice(0, 1).map((c) => c.id));
  }, [open, activeBoard]);

  if (!open) return null;

  const hasPiP = supportsDocumentPiP();

  const toggleId = (id: string) => {
    setSelectedIds((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= 4) return prev;
      return [...prev, id];
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 backdrop-blur-sm p-3 sm:p-5"
      onClick={onClose}
    >
      <div
        className="nhp-modal w-full max-w-xl max-h-[85vh] rounded-3xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--nhp-border)]">
          <div>
            <h3 className="text-base font-bold text-[var(--nhp-text)] flex items-center gap-2">
              <Pin className="w-4 h-4 text-[var(--nhp-accent)]" />
              电脑桌面悬浮窗挂载
            </h3>
            <p className="text-xs text-[var(--nhp-muted)] mt-0.5">
              勾选 1～4 张你想随手看到的卡片，一键“撕下来”浮在屏幕角落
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

        <div className="flex-1 overflow-y-auto nhp-scroll p-5 space-y-4">
          {/* Dynamic Island Featured Launcher */}
          <div className="nhp-island-pill rounded-2xl p-3.5 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-xs font-bold flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                桌面置顶灵动岛模式（胶囊悬浮条）
              </div>
              <p className="text-[11px] text-white/70 mt-1 leading-snug">
                极窄横向灵动岛，浮在微信 / IDE / Word 顶部：实时显示时间、天气、番茄钟、白噪音与一键喝水，可随时展开操作待办和暂存条。
              </p>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={async () => {
                  await floatIslandInPiP();
                  onClose();
                }}
                className="px-3 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                style={{ background: 'var(--nhp-accent)', color: 'var(--nhp-accent-fg)' }}
              >
                <Pin className="w-3.5 h-3.5" />
                置顶灵动岛
              </button>
              <button
                type="button"
                onClick={() => {
                  openMiniIslandWindow();
                  onClose();
                }}
                className="px-2.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-xs text-white/90 cursor-pointer"
              >
                独立窗
              </button>
            </div>
          </div>

          {state.boards.map((board) => (
            <div key={board.id} className="space-y-2">
              <div className="text-xs font-semibold text-[var(--nhp-muted)]">{board.name}</div>
              <div className="grid grid-cols-2 gap-2">
                {board.cards.map((card) => {
                  const rendered = renderCardContent(card);
                  const checked = selectedIds.includes(card.id);
                  return (
                    <button
                      key={card.id}
                      type="button"
                      onClick={() => toggleId(card.id)}
                      className="nhp-tile rounded-xl p-2.5 flex items-center justify-between gap-2 text-left cursor-pointer transition-all"
                      style={
                        checked
                          ? { boxShadow: 'inset 0 0 0 2px var(--nhp-accent)' }
                          : undefined
                      }
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="w-6 h-6 rounded-lg flex items-center justify-center shrink-0"
                          style={{ background: 'var(--nhp-accent-soft)', color: 'var(--nhp-accent)' }}
                        >
                          {rendered.icon}
                        </span>
                        <span className="text-xs font-medium text-[var(--nhp-text)] truncate">
                          {card.title || rendered.title}
                        </span>
                      </div>
                      <span
                        className="w-4 h-4 rounded flex items-center justify-center shrink-0"
                        style={
                          checked
                            ? { background: 'var(--nhp-accent)', color: 'var(--nhp-accent-fg)' }
                            : { border: '1px solid var(--nhp-border-strong)' }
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

        <div className="px-5 py-4 border-t border-[var(--nhp-border)] space-y-2.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <button
              type="button"
              disabled={selectedIds.length === 0}
              onClick={async () => {
                await floatCardsInPiP(selectedIds);
                onClose();
              }}
              className="py-2.5 px-4 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
              style={{ background: 'var(--nhp-accent)', color: 'var(--nhp-accent-fg)' }}
            >
              <Pin className="w-4 h-4" />
              {hasPiP ? '永远置顶悬浮窗 (PiP)' : '弹出悬浮窗'}
            </button>

            <button
              type="button"
              disabled={selectedIds.length === 0}
              onClick={() => {
                openMiniFloatWindow(selectedIds);
                onClose();
              }}
              className="py-2.5 px-4 rounded-xl nhp-tile text-xs font-semibold text-[var(--nhp-text)] inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <AppWindow className="w-4 h-4" />
              独立无边框挂件窗（可多开）
            </button>
          </div>

          <p className="text-[11px] text-[var(--nhp-muted)] text-center">
            {hasPiP
              ? '提示：「永远置顶悬浮窗」可浮在微信、Word、VS Code 等任意软件上方；独立挂件窗支持同时开多个。'
              : '提示：在桌面 Chrome 116+ 中支持「永远置顶悬浮窗」，当前浏览器将使用独立迷你挂件窗。'}
          </p>
        </div>
      </div>
    </div>
  );
};
