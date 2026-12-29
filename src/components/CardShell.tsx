import React, { useEffect, useRef, useState } from 'react';
import {
  AppWindow,
  ArrowLeft,
  ArrowRight,
  Download,
  FolderInput,
  GripVertical,
  Maximize2,
  MoreHorizontal,
  Pencil,
  Pin,
  Trash2,
} from 'lucide-react';
import { useApp } from '../store/AppContext';
import type { CardInstance, CardSize } from '../types';

interface CardShellProps {
  card: CardInstance;
  title: string;
  icon: React.ReactNode;
  headerRight?: React.ReactNode;
  children: React.ReactNode;
  dragging?: boolean;
  dragOver?: boolean;
  onDragStart: () => void;
  onDragOver: (e: React.DragEvent) => void;
  onDrop: () => void;
  onDragEnd: () => void;
}

const SIZE_CLASSES: Record<CardSize, string> = {
  sm: 'col-span-12 sm:col-span-6 lg:col-span-4 min-h-[268px]',
  wide: 'col-span-12 sm:col-span-12 lg:col-span-6 min-h-[278px]',
  large: 'col-span-12 sm:col-span-12 lg:col-span-8 min-h-[278px]',
  tall: 'col-span-12 sm:col-span-6 lg:col-span-4 lg:row-span-2 min-h-[340px]',
};

const SIZE_OPTIONS: Array<{ value: CardSize; label: string }> = [
  { value: 'sm', label: '小 (4列)' },
  { value: 'wide', label: '宽 (6列)' },
  { value: 'large', label: '大宽 (8列)' },
  { value: 'tall', label: '高 (双行)' },
];

export const CardShell: React.FC<CardShellProps> = ({
  card,
  title,
  icon,
  headerRight,
  children,
  dragging,
  dragOver,
  onDragStart,
  onDragOver,
  onDrop,
  onDragEnd,
}) => {
  const {
    state,
    resizeCard,
    renameCard,
    removeCard,
    moveCardStep,
    moveCardToBoard,
    floatCardsInPiP,
    openMiniFloatWindow,
  } = useApp();
  const [menuOpen, setMenuOpen] = useState(false);
  const [editingTitle, setEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState('');
  const menuRef = useRef<HTMLDivElement>(null);
  const titleInputRef = useRef<HTMLInputElement>(null);

  const displayTitle = card.title || title;

  const startRename = () => {
    setTitleDraft(displayTitle);
    setEditingTitle(true);
    setMenuOpen(false);
    window.setTimeout(() => {
      titleInputRef.current?.focus();
      titleInputRef.current?.select();
    }, 20);
  };

  const commitRename = () => {
    renameCard(card.id, titleDraft);
    setEditingTitle(false);
  };

  useEffect(() => {
    if (!menuOpen) return;
    const onOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, [menuOpen]);

  const handleExportCustomCard = () => {
    if (!card.custom) return;
    const payload = {
      schema: 'newhomepage-card/v1',
      size: card.size,
      custom: card.custom,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${card.custom.title || 'custom-card'}.nhp-card.json`;
    a.click();
    URL.revokeObjectURL(url);
    setMenuOpen(false);
  };

  const otherBoards = state.boards.filter((b) => b.id !== state.activeBoardId);

  return (
    <section
      draggable={!editingTitle}
      onDragStart={onDragStart}
      onDragOver={onDragOver}
      onDrop={onDrop}
      onDragEnd={onDragEnd}
      onContextMenu={(e) => {
        // Right-click on card header or empty frame opens card management menu
        if ((e.target as HTMLElement).closest('input, textarea, a')) return;
        e.preventDefault();
        setMenuOpen(true);
      }}
      className={`group relative nhp-surface rounded-2xl p-4 flex flex-col min-w-0 ${SIZE_CLASSES[card.size]} ${
        dragging ? 'opacity-50 scale-[0.99]' : ''
      } ${dragOver ? 'ring-2' : ''}`}
      style={dragOver ? { ['--tw-ring-color' as string]: 'var(--nhp-accent)' } : undefined}
    >
      {/* Card Header */}
      <div className="flex items-center justify-between gap-2 mb-3 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className="hidden sm:inline-flex items-center text-[var(--nhp-muted)] opacity-0 group-hover:opacity-60 cursor-grab active:cursor-grabbing -ml-1 transition-opacity"
            title="拖拽调整卡片顺序"
          >
            <GripVertical className="w-3.5 h-3.5" />
          </span>
          <span
            className="w-6 h-6 rounded-lg flex items-center justify-center shrink-0"
            style={{ background: 'var(--nhp-accent-soft)', color: 'var(--nhp-accent)' }}
          >
            {icon}
          </span>
          {editingTitle ? (
            <input
              ref={titleInputRef}
              type="text"
              value={titleDraft}
              onChange={(e) => setTitleDraft(e.target.value)}
              onBlur={commitRename}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  commitRename();
                } else if (e.key === 'Escape') {
                  e.preventDefault();
                  setEditingTitle(false);
                }
              }}
              placeholder={title}
              className="min-w-0 flex-1 px-2 py-0.5 rounded-lg bg-[var(--nhp-tile)] border border-[var(--nhp-accent)] text-[14px] font-semibold text-[var(--nhp-text)] outline-none"
            />
          ) : (
            <div className="flex items-center gap-1 min-w-0">
              <h2
                onDoubleClick={startRename}
                title="双击可重命名此卡片"
                className="text-[14px] font-semibold tracking-tight text-[var(--nhp-text)] truncate cursor-text"
              >
                {displayTitle}
              </h2>
              <button
                type="button"
                onClick={startRename}
                title="重命名卡片"
                className="w-5 h-5 rounded-md inline-flex items-center justify-center text-[var(--nhp-muted)] opacity-0 group-hover:opacity-75 hover:!opacity-100 hover:text-[var(--nhp-accent)] cursor-pointer shrink-0 transition-opacity"
              >
                <Pencil className="w-3 h-3" />
              </button>
            </div>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {headerRight}
          <button
            type="button"
            onClick={() => void floatCardsInPiP([card.id])}
            title="置顶悬浮此卡片（PiP 桌面悬浮窗）"
            className="hidden sm:inline-flex w-6 h-6 rounded-lg items-center justify-center text-[var(--nhp-muted)] opacity-0 group-hover:opacity-100 hover:text-[var(--nhp-accent)] hover:bg-[var(--nhp-tile)] cursor-pointer transition-all"
          >
            <Pin className="w-3.5 h-3.5" />
          </button>
          <div className="relative" ref={menuRef}>
            <button
              type="button"
              onClick={() => setMenuOpen((v) => !v)}
              aria-label="卡片菜单"
              className="w-6 h-6 rounded-lg inline-flex items-center justify-center text-[var(--nhp-muted)] hover:text-[var(--nhp-text)] hover:bg-[var(--nhp-tile)] cursor-pointer transition-colors"
            >
              <MoreHorizontal className="w-4 h-4" />
            </button>

            {menuOpen && (
              <div className="nhp-modal absolute right-0 top-8 z-30 w-48 rounded-xl p-1.5 text-xs space-y-1">
                <button
                  type="button"
                  onClick={startRename}
                  className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg hover:bg-[var(--nhp-tile)] text-[var(--nhp-text)] cursor-pointer"
                >
                  <Pencil className="w-3.5 h-3.5 text-[var(--nhp-accent)]" /> 重命名卡片
                </button>

                <div className="border-t border-[var(--nhp-border)] my-1" />

                <div className="px-2 py-1 text-[11px] font-medium text-[var(--nhp-muted)] flex items-center gap-1.5">
                  <Maximize2 className="w-3 h-3" /> 调整卡片尺寸
                </div>
                <div className="grid grid-cols-2 gap-1 px-1">
                  {SIZE_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => {
                        resizeCard(card.id, opt.value);
                        setMenuOpen(false);
                      }}
                      className="px-2 py-1 rounded-lg text-[11px] font-medium cursor-pointer text-center"
                      style={
                        card.size === opt.value
                          ? { background: 'var(--nhp-accent)', color: 'var(--nhp-accent-fg)' }
                          : { background: 'var(--nhp-tile)', color: 'var(--nhp-text)' }
                      }
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                <div className="border-t border-[var(--nhp-border)] my-1" />

                <button
                  type="button"
                  onClick={() => {
                    void floatCardsInPiP([card.id]);
                    setMenuOpen(false);
                  }}
                  className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg hover:bg-[var(--nhp-tile)] text-[var(--nhp-text)] cursor-pointer"
                >
                  <Pin className="w-3.5 h-3.5 text-[var(--nhp-accent)]" /> 永远置顶悬浮 (PiP)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    openMiniFloatWindow([card.id]);
                    setMenuOpen(false);
                  }}
                  className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg hover:bg-[var(--nhp-tile)] text-[var(--nhp-text)] cursor-pointer"
                >
                  <AppWindow className="w-3.5 h-3.5 text-[var(--nhp-muted)]" /> 弹出独立挂件小窗
                </button>

                <div className="border-t border-[var(--nhp-border)] my-1" />

                <div className="grid grid-cols-2 gap-1 px-1">
                  <button
                    type="button"
                    onClick={() => {
                      moveCardStep(card.id, -1);
                      setMenuOpen(false);
                    }}
                    className="flex items-center justify-center gap-1 py-1.5 rounded-lg nhp-tile text-[var(--nhp-text)] cursor-pointer"
                  >
                    <ArrowLeft className="w-3 h-3" /> 前移
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      moveCardStep(card.id, 1);
                      setMenuOpen(false);
                    }}
                    className="flex items-center justify-center gap-1 py-1.5 rounded-lg nhp-tile text-[var(--nhp-text)] cursor-pointer"
                  >
                    后移 <ArrowRight className="w-3 h-3" />
                  </button>
                </div>

                {otherBoards.length > 0 && (
                  <>
                    <div className="border-t border-[var(--nhp-border)] my-1" />

                <button
                  type="button"
                  onClick={() => {
                    void floatCardsInPiP([card.id]);
                    setMenuOpen(false);
                  }}
                  className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg hover:bg-[var(--nhp-tile)] text-[var(--nhp-text)] cursor-pointer"
                >
                  <Pin className="w-3.5 h-3.5 text-[var(--nhp-accent)]" /> 永远置顶悬浮 (PiP)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    openMiniFloatWindow([card.id]);
                    setMenuOpen(false);
                  }}
                  className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg hover:bg-[var(--nhp-tile)] text-[var(--nhp-text)] cursor-pointer"
                >
                  <AppWindow className="w-3.5 h-3.5 text-[var(--nhp-muted)]" /> 弹出独立挂件小窗
                </button>

                <div className="border-t border-[var(--nhp-border)] my-1" />
                    <div className="px-2 py-0.5 text-[11px] text-[var(--nhp-muted)] flex items-center gap-1">
                      <FolderInput className="w-3 h-3" /> 移动到看板
                    </div>
                    {otherBoards.map((b) => (
                      <button
                        key={b.id}
                        type="button"
                        onClick={() => {
                          moveCardToBoard(card.id, b.id);
                          setMenuOpen(false);
                        }}
                        className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-[var(--nhp-tile)] text-[var(--nhp-text)] cursor-pointer"
                      >
                        → {b.name}
                      </button>
                    ))}
                  </>
                )}

                {card.custom && (
                  <>
                    <div className="border-t border-[var(--nhp-border)] my-1" />

                <button
                  type="button"
                  onClick={() => {
                    void floatCardsInPiP([card.id]);
                    setMenuOpen(false);
                  }}
                  className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg hover:bg-[var(--nhp-tile)] text-[var(--nhp-text)] cursor-pointer"
                >
                  <Pin className="w-3.5 h-3.5 text-[var(--nhp-accent)]" /> 永远置顶悬浮 (PiP)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    openMiniFloatWindow([card.id]);
                    setMenuOpen(false);
                  }}
                  className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg hover:bg-[var(--nhp-tile)] text-[var(--nhp-text)] cursor-pointer"
                >
                  <AppWindow className="w-3.5 h-3.5 text-[var(--nhp-muted)]" /> 弹出独立挂件小窗
                </button>

                <div className="border-t border-[var(--nhp-border)] my-1" />
                    <button
                      type="button"
                      onClick={handleExportCustomCard}
                      className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg hover:bg-[var(--nhp-tile)] text-[var(--nhp-text)] cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" /> 导出卡片 JSON
                    </button>
                  </>
                )}

                <div className="border-t border-[var(--nhp-border)] my-1" />

                <button
                  type="button"
                  onClick={() => {
                    void floatCardsInPiP([card.id]);
                    setMenuOpen(false);
                  }}
                  className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg hover:bg-[var(--nhp-tile)] text-[var(--nhp-text)] cursor-pointer"
                >
                  <Pin className="w-3.5 h-3.5 text-[var(--nhp-accent)]" /> 永远置顶悬浮 (PiP)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    openMiniFloatWindow([card.id]);
                    setMenuOpen(false);
                  }}
                  className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg hover:bg-[var(--nhp-tile)] text-[var(--nhp-text)] cursor-pointer"
                >
                  <AppWindow className="w-3.5 h-3.5 text-[var(--nhp-muted)]" /> 弹出独立挂件小窗
                </button>

                <div className="border-t border-[var(--nhp-border)] my-1" />
                <button
                  type="button"
                  onClick={() => {
                    removeCard(card.id);
                    setMenuOpen(false);
                  }}
                  className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg cursor-pointer"
                  style={{ color: 'var(--nhp-danger)' }}
                >
                  <Trash2 className="w-3.5 h-3.5" /> 从看板移除
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Card Body */}
      <div className="flex-1 min-h-0 min-w-0 flex flex-col">{children}</div>
    </section>
  );
};
