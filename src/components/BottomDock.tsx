import React, { useState } from 'react';
import { Cloud, Palette, Plus, Sparkles } from 'lucide-react';
import { useApp } from '../store/AppContext';

interface BottomDockProps {
  onOpenAddCard: () => void;
  onOpenTheme: () => void;
  onOpenSync: () => void;
}

export const BottomDock: React.FC<BottomDockProps> = ({
  onOpenAddCard,
  onOpenTheme,
  onOpenSync,
}) => {
  const { state, activeBoard, authSession, setActiveBoardId, addBoard, syncConfig, syncStatus } = useApp();
  const [addingBoard, setAddingBoard] = useState(false);
  const [newBoardName, setNewBoardName] = useState('');

  const handleCreateBoard = (e: React.FormEvent) => {
    e.preventDefault();
    if (newBoardName.trim()) {
      addBoard(newBoardName.trim());
      setNewBoardName('');
    }
    setAddingBoard(false);
  };

  const syncDotColor =
    !authSession && syncConfig.provider === 'none'
      ? 'var(--nhp-muted)'
      : syncStatus.state === 'error'
        ? 'var(--nhp-danger)'
        : syncStatus.state === 'syncing'
          ? 'var(--nhp-accent)'
          : 'var(--nhp-success)';

  return (
    <div className="fixed left-1/2 -translate-x-1/2 safe-dock-bottom z-30 max-w-[95vw]">
      <nav
        aria-label="多看板切换栏"
        className="nhp-dock rounded-full px-2 py-1.5 flex items-center gap-1 sm:gap-1.5"
      >
        {/* Add Card / AI Studio Button */}
        <button
          type="button"
          onClick={onOpenAddCard}
          title="添加小卡片 / AI 卡片工坊"
          className="h-9 px-3 rounded-full inline-flex items-center gap-1.5 text-xs font-semibold cursor-pointer transition-transform active:scale-95 shrink-0"
          style={{ background: 'var(--nhp-accent)', color: 'var(--nhp-accent-fg)' }}
        >
          <Plus className="w-4 h-4" />
          <span className="hidden sm:inline">卡片</span>
        </button>

        <div className="w-px h-5 bg-[var(--nhp-border-strong)] mx-0.5 shrink-0" />

        {/* Multi-board Pills */}
        <div className="flex items-center gap-1 overflow-x-auto max-w-[52vw] sm:max-w-[440px] nhp-scroll">
          {state.boards.map((board) => {
            const active = board.id === activeBoard.id;
            return (
              <button
                key={board.id}
                type="button"
                onClick={() => setActiveBoardId(board.id)}
                className="h-8 px-3 rounded-full text-xs font-medium whitespace-nowrap cursor-pointer transition-all"
                style={
                  active
                    ? {
                        background: 'var(--nhp-tile)',
                        color: 'var(--nhp-text)',
                        boxShadow: 'inset 0 0 0 1px var(--nhp-border-strong)',
                      }
                    : { color: 'var(--nhp-muted)' }
                }
              >
                {board.name}
              </button>
            );
          })}

          {addingBoard ? (
            <form onSubmit={handleCreateBoard} className="inline-flex items-center">
              <input
                type="text"
                autoFocus
                value={newBoardName}
                onChange={(e) => setNewBoardName(e.target.value)}
                onBlur={() => setAddingBoard(false)}
                placeholder="看板名…"
                className="w-20 h-7 px-2 rounded-full text-xs nhp-tile text-[var(--nhp-text)] outline-none"
              />
            </form>
          ) : (
            <button
              type="button"
              onClick={() => setAddingBoard(true)}
              title="新建看板"
              className="w-7 h-7 rounded-full inline-flex items-center justify-center text-[var(--nhp-muted)] hover:text-[var(--nhp-text)] hover:bg-[var(--nhp-tile)] cursor-pointer shrink-0"
            >
              <Sparkles className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div className="w-px h-5 bg-[var(--nhp-border-strong)] mx-0.5 shrink-0" />

        {/* Quick Theme & Sync Buttons */}
        <button
          type="button"
          onClick={onOpenTheme}
          title="主题工作室"
          className="w-9 h-9 rounded-full inline-flex items-center justify-center text-[var(--nhp-text)] hover:bg-[var(--nhp-tile)] cursor-pointer shrink-0"
        >
          <Palette className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={onOpenSync}
          title="云同步与备份"
          className="relative w-9 h-9 rounded-full inline-flex items-center justify-center text-[var(--nhp-text)] hover:bg-[var(--nhp-tile)] cursor-pointer shrink-0"
        >
          <Cloud className="w-4 h-4" />
          <span
            className="absolute top-2 right-2 w-2 h-2 rounded-full"
            style={{ background: syncDotColor }}
          />
        </button>
      </nav>
    </div>
  );
};
