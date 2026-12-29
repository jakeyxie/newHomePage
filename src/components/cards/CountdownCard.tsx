import React, { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Pencil, Plus, Repeat, Trash2, X } from 'lucide-react';
import { offsetDateISO } from '../../data/defaults';
import { useApp } from '../../store/AppContext';
import type { CountdownItem } from '../../types';

const QUICK_EMOJIS = ['❤️', '🎂', '💍', '💰', '🎉', '✈️', '🎯', '📚', '🏠', '⭐'];

function parseIso(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y || 2026, (m || 1) - 1, d || 1);
}

function analyzeCountdown(cd: CountdownItem, todayIso: string) {
  const today = parseIso(todayIso);
  const origin = parseIso(cd.targetDate);
  const dayMs = 86400000;

  if (cd.annualRepeat) {
    // Annual Anniversary Mode: find next occurrence + total elapsed days/years
    let nextDate = new Date(today.getFullYear(), origin.getMonth(), origin.getDate());
    if (nextDate.getTime() < today.getTime()) {
      nextDate = new Date(today.getFullYear() + 1, origin.getMonth(), origin.getDate());
    }
    const daysToNext = Math.round((nextDate.getTime() - today.getTime()) / dayMs);
    const nextOrdinal = Math.max(1, nextDate.getFullYear() - origin.getFullYear());
    const elapsedDays = Math.max(0, Math.round((today.getTime() - origin.getTime()) / dayMs));
    return {
      isAnnual: true,
      daysToNext,
      nextOrdinal,
      elapsedDays,
      diff: daysToNext,
    };
  }

  const diff = Math.round((origin.getTime() - today.getTime()) / dayMs);
  return {
    isAnnual: false,
    daysToNext: diff,
    nextOrdinal: 0,
    elapsedDays: 0,
    diff,
  };
}

interface CountdownDraft {
  id?: string;
  title: string;
  targetDate: string;
  emoji: string;
  annualRepeat: boolean;
}

export const CountdownCard: React.FC = () => {
  const { state, nowTick, todayIso, updateData } = useApp();
  const countdowns = state.data.countdowns;

  const [modalDraft, setModalDraft] = useState<CountdownDraft | null>(null);

  const timeProgress = useMemo(() => {
    const now = new Date(nowTick);
    const dayPct = Math.round(((now.getHours() * 60 + now.getMinutes()) / 1440) * 100);
    const dow = (now.getDay() + 6) % 7;
    const weekPct = Math.round(((dow + now.getHours() / 24) / 7) * 100);
    const startOfYear = new Date(now.getFullYear(), 0, 1).getTime();
    const endOfYear = new Date(now.getFullYear() + 1, 0, 1).getTime();
    const yearPct = Math.round(((now.getTime() - startOfYear) / (endOfYear - startOfYear)) * 100);
    return [
      { label: '今日', pct: dayPct },
      { label: '本周', pct: weekPct },
      { label: `${now.getFullYear()}年`, pct: yearPct },
    ];
  }, [nowTick]);

  const openAdd = () => {
    setModalDraft({
      title: '',
      targetDate: offsetDateISO(14),
      emoji: '❤️',
      annualRepeat: false,
    });
  };

  const openEdit = (cd: CountdownItem) => {
    setModalDraft({
      id: cd.id,
      title: cd.title,
      targetDate: cd.targetDate,
      emoji: cd.emoji || '📌',
      annualRepeat: Boolean(cd.annualRepeat),
    });
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!modalDraft || !modalDraft.title.trim() || !modalDraft.targetDate) return;

    if (modalDraft.id) {
      updateData('countdowns', (prev) =>
        prev.map((c) =>
          c.id === modalDraft.id
            ? {
                ...c,
                title: modalDraft.title.trim(),
                targetDate: modalDraft.targetDate,
                emoji: modalDraft.emoji.trim() || '📌',
                annualRepeat: modalDraft.annualRepeat,
              }
            : c
        )
      );
    } else {
      updateData('countdowns', (prev) => [
        ...prev,
        {
          id: `cd-${Date.now()}`,
          title: modalDraft.title.trim(),
          targetDate: modalDraft.targetDate,
          emoji: modalDraft.emoji.trim() || '📌',
          annualRepeat: modalDraft.annualRepeat,
        },
      ]);
    }
    setModalDraft(null);
  };

  return (
    <div className="flex flex-col h-full justify-between gap-2.5">
      {/* Live Auto-Refreshing Time Progress Bars */}
      <div className="grid grid-cols-3 gap-1.5">
        {timeProgress.map((tp) => (
          <div key={tp.label} className="nhp-tile rounded-xl p-2 space-y-1">
            <div className="flex items-center justify-between text-[10px]">
              <span className="text-[var(--nhp-muted)] truncate">{tp.label}</span>
              <span className="font-bold tabular-nums text-[var(--nhp-text)]">{tp.pct}%</span>
            </div>
            <div className="h-1.5 rounded-full bg-[var(--nhp-card)] overflow-hidden">
              <div
                className="h-full rounded-full transition-all duration-500"
                style={{ width: `${tp.pct}%`, background: 'var(--nhp-accent)' }}
              />
            </div>
          </div>
        ))}
      </div>

      {/* Countdowns Header */}
      <div className="flex items-center justify-between text-xs">
        <span className="text-[11px] font-medium text-[var(--nhp-muted)]">
          倒数日 / 周年纪念（点击可编辑）
        </span>
        <button
          type="button"
          onClick={openAdd}
          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold cursor-pointer"
          style={{ background: 'var(--nhp-accent-soft)', color: 'var(--nhp-accent)' }}
        >
          <Plus className="w-3 h-3" /> 新建
        </button>
      </div>

      {/* Countdown & Anniversary List */}
      <div className="space-y-1.5 flex-1 overflow-y-auto nhp-scroll max-h-[155px]">
        {countdowns.length === 0 ? (
          <div className="py-8 text-center text-xs text-[var(--nhp-muted)]">
            点右上角添加重要倒数日或周年纪念日 ✨
          </div>
        ) : (
          countdowns.map((cd) => {
            const info = analyzeCountdown(cd, todayIso);
            return (
              <div
                key={cd.id}
                onClick={() => openEdit(cd)}
                title="点击编辑此倒数日 / 纪念日"
                className="group/cd nhp-tile rounded-xl px-2.5 py-2 flex items-center justify-between gap-2 cursor-pointer"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span className="shrink-0">{cd.emoji}</span>
                    <span className="text-xs font-semibold text-[var(--nhp-text)] truncate">
                      {cd.title}
                    </span>
                    {info.isAnnual && (
                      <span
                        className="inline-flex items-center gap-0.5 text-[10px] font-semibold px-1.5 py-0.5 rounded-full shrink-0"
                        style={{ background: 'var(--nhp-accent-soft)', color: 'var(--nhp-accent)' }}
                      >
                        <Repeat className="w-2.5 h-2.5" /> 周年
                      </span>
                    )}
                  </div>
                  <div className="text-[10px] text-[var(--nhp-muted)] mt-0.5 tabular-nums truncate">
                    {info.isAnnual
                      ? `始于 ${cd.targetDate} · 已过 ${info.elapsedDays} 天 · 距第 ${info.nextOrdinal} 周年`
                      : cd.targetDate}
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <div className="text-right">
                    <div
                      className="text-base font-bold tabular-nums leading-tight"
                      style={{ color: 'var(--nhp-accent)' }}
                    >
                      {info.diff === 0 ? '今天' : Math.abs(info.diff)}
                    </div>
                    {info.diff !== 0 && (
                      <div className="text-[10px] text-[var(--nhp-muted)]">
                        {info.diff > 0 ? '天后' : '天前'}
                      </div>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      openEdit(cd);
                    }}
                    className="opacity-0 group-hover/cd:opacity-100 text-[var(--nhp-muted)] hover:text-[var(--nhp-accent)] cursor-pointer transition-opacity"
                    aria-label="编辑"
                  >
                    <Pencil className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      updateData('countdowns', (prev) => prev.filter((x) => x.id !== cd.id));
                    }}
                    className="opacity-0 group-hover/cd:opacity-100 text-[var(--nhp-muted)] hover:text-[var(--nhp-danger)] cursor-pointer transition-opacity"
                    aria-label="删除"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Add / Edit Countdown & Anniversary Modal */}
      {modalDraft &&
        createPortal(
          <div
            className="fixed inset-0 z-[60] flex items-center justify-center bg-black/45 backdrop-blur-sm p-4"
            onClick={() => setModalDraft(null)}
          >
            <form
              onSubmit={handleSave}
              onClick={(e) => e.stopPropagation()}
              className="nhp-modal w-full max-w-md rounded-3xl overflow-hidden flex flex-col"
            >
              <div className="flex items-center justify-between px-5 py-3.5 border-b border-[var(--nhp-border)]">
                <h4 className="text-sm font-bold text-[var(--nhp-text)]">
                  {modalDraft.id ? '编辑倒数日 / 纪念日' : '新建倒数日 / 纪念日'}
                </h4>
                <button
                  type="button"
                  onClick={() => setModalDraft(null)}
                  className="w-7 h-7 rounded-full nhp-tile inline-flex items-center justify-center text-[var(--nhp-muted)] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-5 space-y-3.5 text-xs">
                <div className="space-y-1.5">
                  <span className="text-[11px] font-medium text-[var(--nhp-muted)]">选择图标</span>
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {QUICK_EMOJIS.map((em) => (
                      <button
                        key={em}
                        type="button"
                        onClick={() => setModalDraft({ ...modalDraft, emoji: em })}
                        className="w-8 h-8 rounded-xl text-base inline-flex items-center justify-center cursor-pointer"
                        style={
                          modalDraft.emoji === em
                            ? { background: 'var(--nhp-accent-soft)', boxShadow: 'inset 0 0 0 1.5px var(--nhp-accent)' }
                            : { background: 'var(--nhp-tile)' }
                        }
                      >
                        {em}
                      </button>
                    ))}
                    <input
                      type="text"
                      value={modalDraft.emoji}
                      onChange={(e) => setModalDraft({ ...modalDraft, emoji: e.target.value })}
                      className="w-10 h-8 rounded-xl nhp-tile text-center text-base outline-none"
                      title="自定义 Emoji"
                    />
                  </div>
                </div>

                <label className="block space-y-1">
                  <span className="text-[11px] font-medium text-[var(--nhp-muted)]">名称</span>
                  <input
                    autoFocus
                    type="text"
                    required
                    value={modalDraft.title}
                    onChange={(e) => setModalDraft({ ...modalDraft, title: e.target.value })}
                    placeholder="例如：恋爱周年纪念日 / 妈妈生日 / 发薪日"
                    className="w-full px-3 py-2 rounded-xl nhp-tile text-[var(--nhp-text)] outline-none"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="text-[11px] font-medium text-[var(--nhp-muted)]">
                    {modalDraft.annualRepeat ? '起始 / 纪念日期（会按每年同月同日循环）' : '目标日期'}
                  </span>
                  <input
                    type="date"
                    required
                    value={modalDraft.targetDate}
                    onChange={(e) => setModalDraft({ ...modalDraft, targetDate: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl nhp-tile text-[var(--nhp-text)] outline-none"
                  />
                </label>

                <label className="nhp-tile rounded-2xl p-3 flex items-center justify-between gap-2 cursor-pointer">
                  <div>
                    <div className="font-semibold text-[var(--nhp-text)] flex items-center gap-1.5">
                      <Repeat className="w-3.5 h-3.5 text-[var(--nhp-accent)]" />
                      每年周年重复（纪念日 / 生日模式）
                    </div>
                    <div className="text-[11px] text-[var(--nhp-muted)] mt-0.5">
                      开启后自动计算已过天数与距下一周年倒计时，并每年同步到月历
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={modalDraft.annualRepeat}
                    onChange={(e) =>
                      setModalDraft({ ...modalDraft, annualRepeat: e.target.checked })
                    }
                    className="accent-[var(--nhp-accent)] w-4 h-4 shrink-0"
                  />
                </label>

                <div className="flex items-center justify-between pt-2 border-t border-[var(--nhp-border)]">
                  {modalDraft.id ? (
                    <button
                      type="button"
                      onClick={() => {
                        updateData('countdowns', (prev) =>
                          prev.filter((x) => x.id !== modalDraft.id)
                        );
                        setModalDraft(null);
                      }}
                      className="px-3 py-1.5 rounded-xl font-medium inline-flex items-center gap-1 cursor-pointer"
                      style={{ color: 'var(--nhp-danger)' }}
                    >
                      <Trash2 className="w-3.5 h-3.5" /> 删除
                    </button>
                  ) : (
                    <span />
                  )}

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setModalDraft(null)}
                      className="px-3 py-1.5 rounded-xl nhp-tile text-[var(--nhp-muted)] cursor-pointer"
                    >
                      取消
                    </button>
                    <button
                      type="submit"
                      className="px-4 py-1.5 rounded-xl font-semibold cursor-pointer"
                      style={{ background: 'var(--nhp-accent)', color: 'var(--nhp-accent-fg)' }}
                    >
                      保存
                    </button>
                  </div>
                </div>
              </div>
            </form>
          </div>,
          document.body
        )}
    </div>
  );
};
