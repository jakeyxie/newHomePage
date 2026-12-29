import React, { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Bell, Calendar, CalendarClock, Check, Inbox, Plus, Trash2, X } from 'lucide-react';
import { formatDateISO, offsetDateISO } from '../../data/defaults';
import { useApp } from '../../store/AppContext';
import type { AgendaItem, AgendaPeriod } from '../../types';

const TODAY_PERIODS: Array<{ key: Exclude<AgendaPeriod, 'backlog'>; label: string }> = [
  { key: 'morning', label: '上午' },
  { key: 'afternoon', label: '下午' },
  { key: 'evening', label: '晚上' },
];

const ALL_PERIOD_LABELS: Record<AgendaPeriod, string> = {
  backlog: '总待办',
  morning: '上午',
  afternoon: '下午',
  evening: '晚上',
};

type ViewTab = 'today' | 'all';
type AllFilter = 'all' | 'backlog' | 'today' | 'scheduled' | 'done';

function defaultNextHourTime(): string {
  const d = new Date();
  const nextHour = (d.getHours() + 1) % 24;
  return `${String(nextHour).padStart(2, '0')}:00`;
}

function isAlarmOverdue(item: AgendaItem): boolean {
  if (item.done || !item.dueDate) return false;
  const now = Date.now();
  if (item.alarmEnabled && item.remindTime) {
    const t = new Date(`${item.dueDate}T${item.remindTime}:00`).getTime();
    return !Number.isNaN(t) && t < now;
  }
  return item.dueDate < formatDateISO();
}

function shortDateBadge(iso: string): string {
  const today = formatDateISO();
  if (iso === today) return '今天';
  if (iso === offsetDateISO(1)) return '明天';
  const parts = iso.split('-');
  if (parts.length === 3) return `${Number(parts[1])}/${Number(parts[2])}`;
  return iso;
}

export const DailyAgendaCard: React.FC = () => {
  const { state, updateData } = useApp();
  const [view, setView] = useState<ViewTab>('today');
  const [allFilter, setAllFilter] = useState<AllFilter>('all');

  // Inline add state (Today view)
  const [addingPeriod, setAddingPeriod] = useState<AgendaPeriod | null>(null);
  const [draft, setDraft] = useState('');

  // Quick add bar (All / Backlog view)
  const [allDraft, setAllDraft] = useState('');
  const [allDraftPeriod, setAllDraftPeriod] = useState<AgendaPeriod>('backlog');
  const [allDraftDate, setAllDraftDate] = useState('');
  const [allDraftTime, setAllDraftTime] = useState('');

  // Detail & Edit Modal state (for inspecting/editing long todos & setting Date/Alarm!)
  const [inspectId, setInspectId] = useState<string | null>(null);

  const items = state.data.agenda;

  const todayItems = useMemo(() => items.filter((i) => i.period !== 'backlog'), [items]);
  const todayUndone = todayItems.filter((i) => !i.done).length;
  const allUndone = items.filter((i) => !i.done).length;

  const progressItems = view === 'today' ? todayItems : items;
  const doneCount = progressItems.filter((i) => i.done).length;
  const pct = progressItems.length ? Math.round((doneCount / progressItems.length) * 100) : 0;

  const filteredAllItems = useMemo(() => {
    return items.filter((i) => {
      if (allFilter === 'backlog') return i.period === 'backlog' && !i.done;
      if (allFilter === 'today') return i.period !== 'backlog' && !i.done;
      if (allFilter === 'scheduled') return Boolean(i.dueDate) && !i.done;
      if (allFilter === 'done') return i.done;
      return true;
    });
  }, [items, allFilter]);

  const inspectedItem: AgendaItem | null = useMemo(
    () => (inspectId ? items.find((i) => i.id === inspectId) || null : null),
    [inspectId, items]
  );

  const handleAddInPeriod = (period: AgendaPeriod) => {
    const text = draft.trim();
    if (text) {
      updateData('agenda', (prev) => [
        ...prev,
        {
          id: `ag-${Date.now()}`,
          text,
          period,
          dueDate: formatDateISO(),
          done: false,
          createdAt: Date.now(),
        },
      ]);
    }
    setDraft('');
    setAddingPeriod(null);
  };

  const handleQuickAddAll = (e: React.FormEvent) => {
    e.preventDefault();
    const text = allDraft.trim();
    if (!text) return;
    const dueDate = allDraftDate || (allDraftTime ? formatDateISO() : undefined);
    const alarmEnabled = Boolean(allDraftTime);
    updateData('agenda', (prev) => [
      {
        id: `ag-${Date.now()}`,
        text,
        period: allDraftPeriod,
        dueDate,
        remindTime: allDraftTime || undefined,
        alarmEnabled,
        done: false,
        createdAt: Date.now(),
      },
      ...prev,
    ]);
    setAllDraft('');
    setAllDraftDate('');
    setAllDraftTime('');
  };

  const toggleItem = (id: string) => {
    updateData('agenda', (prev) =>
      prev.map((i) => (i.id === id ? { ...i, done: !i.done, snoozedUntil: undefined } : i))
    );
  };

  const updateItem = (id: string, patch: Partial<AgendaItem>) => {
    updateData('agenda', (prev) =>
      prev.map((i) => {
        if (i.id !== id) return i;
        const next = { ...i, ...patch };
        // Clear old alert key whenever user changes date/time/alarm so new alarm will fire cleanly
        if (
          patch.dueDate !== undefined ||
          patch.remindTime !== undefined ||
          patch.alarmEnabled !== undefined
        ) {
          next.lastAlertedKey = undefined;
          next.snoozedUntil = undefined;
        }
        return next;
      })
    );
  };

  const removeItem = (id: string) => {
    updateData('agenda', (prev) => prev.filter((i) => i.id !== id));
    if (inspectId === id) setInspectId(null);
  };

  const toggleAlarmOnInspected = (item: AgendaItem) => {
    const enabling = !item.alarmEnabled;
    if (enabling) {
      updateItem(item.id, {
        alarmEnabled: true,
        dueDate: item.dueDate || formatDateISO(),
        remindTime: item.remindTime || defaultNextHourTime(),
      });
      if (typeof Notification !== 'undefined' && Notification.permission === 'default') {
        void Notification.requestPermission();
      }
    } else {
      updateItem(item.id, { alarmEnabled: false });
    }
  };

  const renderScheduleBadge = (item: AgendaItem) => {
    if (!item.dueDate && !item.alarmEnabled) return null;
    const overdue = isAlarmOverdue(item);
    return (
      <span
        className="inline-flex items-center gap-0.5 text-[10px] font-medium px-1.5 py-0.5 rounded-md tabular-nums shrink-0"
        style={
          overdue
            ? { background: 'var(--nhp-danger-soft)', color: 'var(--nhp-danger)' }
            : item.alarmEnabled
              ? { background: 'var(--nhp-accent-soft)', color: 'var(--nhp-accent)' }
              : { background: 'var(--nhp-card)', color: 'var(--nhp-muted)' }
        }
      >
        {item.alarmEnabled ? <Bell className="w-2.5 h-2.5" /> : <Calendar className="w-2.5 h-2.5" />}
        {item.dueDate && <span>{shortDateBadge(item.dueDate)}</span>}
        {item.alarmEnabled && item.remindTime && <span>{item.remindTime}</span>}
      </span>
    );
  };

  return (
    <div className="flex flex-col h-full justify-between gap-2.5 min-w-0">
      {/* Top View Switcher: 今日要事 | 总待办 */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex items-center gap-1 nhp-tile p-0.5 rounded-xl text-[11px]">
          <button
            type="button"
            onClick={() => setView('today')}
            className="px-2.5 py-1 rounded-lg font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors"
            style={
              view === 'today'
                ? { background: 'var(--nhp-card)', color: 'var(--nhp-accent)' }
                : { color: 'var(--nhp-muted)' }
            }
          >
            <CalendarClock className="w-3 h-3" />
            今日要事
            <span className="tabular-nums opacity-75">{todayUndone}</span>
          </button>
          <button
            type="button"
            onClick={() => setView('all')}
            className="px-2.5 py-1 rounded-lg font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors"
            style={
              view === 'all'
                ? { background: 'var(--nhp-card)', color: 'var(--nhp-accent)' }
                : { color: 'var(--nhp-muted)' }
            }
          >
            <Inbox className="w-3 h-3" />
            总待办
            <span className="tabular-nums opacity-75">{allUndone}</span>
          </button>
        </div>

        {view === 'all' && (
          <div className="flex items-center gap-1 text-[10px]">
            {(
              [
                ['all', '全部'],
                ['backlog', '未排期'],
                ['scheduled', '已定时'],
                ['done', '已完成'],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => setAllFilter(k)}
                className="px-1.5 py-0.5 rounded-md font-medium cursor-pointer"
                style={
                  allFilter === k
                    ? { background: 'var(--nhp-accent-soft)', color: 'var(--nhp-accent)' }
                    : { color: 'var(--nhp-muted)' }
                }
              >
                {label}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* View 1: 今日要事 (3-Column Time-Blocked Grid) */}
      {view === 'today' ? (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 flex-1 min-h-0 min-w-0">
          {TODAY_PERIODS.map((p) => {
            const group = todayItems.filter((i) => i.period === p.key);
            const groupDone = group.filter((i) => i.done).length;
            return (
              <div
                key={p.key}
                className="nhp-tile rounded-xl p-2.5 flex flex-col min-h-[135px] min-w-0 overflow-hidden"
              >
                <div className="flex items-center justify-between mb-2 shrink-0">
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-semibold text-[var(--nhp-text)]">{p.label}</span>
                    <span className="text-[11px] text-[var(--nhp-muted)] tabular-nums">
                      {groupDone}/{group.length}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setAddingPeriod(p.key);
                      setDraft('');
                    }}
                    className="w-5 h-5 rounded-md inline-flex items-center justify-center text-[var(--nhp-muted)] hover:text-[var(--nhp-accent)] cursor-pointer"
                    title={`在${p.label}新增`}
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="space-y-1.5 flex-1 overflow-y-auto nhp-scroll max-h-[136px] min-w-0">
                  {group.map((item) => (
                    <div
                      key={item.id}
                      className="group/row flex items-start gap-1.5 text-xs leading-snug min-w-0"
                    >
                      <button
                        type="button"
                        onClick={() => toggleItem(item.id)}
                        className="mt-0.5 w-4 h-4 rounded-[5px] border flex items-center justify-center shrink-0 cursor-pointer transition-colors"
                        style={
                          item.done
                            ? {
                                background: 'var(--nhp-accent)',
                                borderColor: 'var(--nhp-accent)',
                                color: 'var(--nhp-accent-fg)',
                              }
                            : { borderColor: 'var(--nhp-border-strong)' }
                        }
                        aria-label="切换完成状态"
                      >
                        {item.done && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                      </button>

                      <button
                        type="button"
                        onClick={() => setInspectId(item.id)}
                        title="点击查看详情、设日期与闹钟提醒"
                        className="flex-1 min-w-0 text-left cursor-pointer space-y-0.5"
                      >
                        <span
                          className={`line-clamp-2 break-all hover:text-[var(--nhp-accent)] transition-colors ${
                            item.done
                              ? 'line-through text-[var(--nhp-muted)]'
                              : 'text-[var(--nhp-text)]'
                          }`}
                        >
                          {item.text}
                        </span>
                        {(item.alarmEnabled || (item.dueDate && item.dueDate !== formatDateISO())) && (
                          <div className="pt-0.5">{renderScheduleBadge(item)}</div>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => removeItem(item.id)}
                        className="opacity-0 group-hover/row:opacity-100 text-[var(--nhp-muted)] hover:text-[var(--nhp-danger)] cursor-pointer shrink-0 transition-opacity"
                        aria-label="删除"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  ))}

                  {addingPeriod === p.key && (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        handleAddInPeriod(p.key);
                      }}
                    >
                      <input
                        autoFocus
                        type="text"
                        value={draft}
                        onChange={(e) => setDraft(e.target.value)}
                        onBlur={() => handleAddInPeriod(p.key)}
                        placeholder="输入待办回车…"
                        className="w-full px-2 py-1 rounded-lg bg-[var(--nhp-card)] border border-[var(--nhp-border-strong)] text-xs text-[var(--nhp-text)] outline-none"
                      />
                    </form>
                  )}

                  {group.length === 0 && addingPeriod !== p.key && (
                    <button
                      type="button"
                      onClick={() => setAddingPeriod(p.key)}
                      className="w-full py-3 text-[11px] text-[var(--nhp-muted)] hover:text-[var(--nhp-text)] text-center cursor-pointer"
                    >
                      + 记一条
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        /* View 2: 总待办 (Master Backlog + Quick Date/Alarm Bar) */
        <div className="flex flex-col flex-1 min-h-0 min-w-0 gap-2">
          <form onSubmit={handleQuickAddAll} className="space-y-1.5">
            <div className="flex items-center gap-1.5">
              <select
                value={allDraftPeriod}
                onChange={(e) => setAllDraftPeriod(e.target.value as AgendaPeriod)}
                className="px-2 py-1.5 rounded-xl nhp-tile text-[11px] font-medium text-[var(--nhp-text)] outline-none cursor-pointer shrink-0"
              >
                <option value="backlog">总待办</option>
                <option value="morning">今天上午</option>
                <option value="afternoon">今天下午</option>
                <option value="evening">今天晚上</option>
              </select>
              <input
                type="text"
                value={allDraft}
                onChange={(e) => setAllDraft(e.target.value)}
                placeholder="新增待办，可选下方日期与闹钟自动同步到月历…"
                className="flex-1 min-w-0 px-2.5 py-1.5 rounded-xl nhp-tile text-xs text-[var(--nhp-text)] placeholder:text-[var(--nhp-muted)] outline-none"
              />
              <button
                type="submit"
                className="px-2.5 py-1.5 rounded-xl text-xs font-semibold shrink-0 cursor-pointer"
                style={{ background: 'var(--nhp-accent)', color: 'var(--nhp-accent-fg)' }}
              >
                添加
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
              <label className="inline-flex items-center gap-1 px-2 py-1 rounded-lg nhp-tile text-[var(--nhp-muted)]">
                <Calendar className="w-3 h-3 text-[var(--nhp-accent)]" />
                <input
                  type="date"
                  value={allDraftDate}
                  onChange={(e) => setAllDraftDate(e.target.value)}
                  className="bg-transparent text-[var(--nhp-text)] outline-none text-[11px]"
                />
              </label>
              <label className="inline-flex items-center gap-1 px-2 py-1 rounded-lg nhp-tile text-[var(--nhp-muted)]">
                <Bell className="w-3 h-3 text-[var(--nhp-accent)]" />
                <input
                  type="time"
                  value={allDraftTime}
                  onChange={(e) => setAllDraftTime(e.target.value)}
                  className="bg-transparent text-[var(--nhp-text)] outline-none text-[11px]"
                />
              </label>
              {(allDraftDate || allDraftTime) && (
                <button
                  type="button"
                  onClick={() => {
                    setAllDraftDate('');
                    setAllDraftTime('');
                  }}
                  className="text-[10px] text-[var(--nhp-muted)] hover:text-[var(--nhp-text)] cursor-pointer"
                >
                  清除定时
                </button>
              )}
            </div>
          </form>

          <div className="flex-1 overflow-y-auto nhp-scroll max-h-[122px] space-y-1.5 min-w-0">
            {filteredAllItems.length === 0 ? (
              <div className="py-6 text-center text-xs text-[var(--nhp-muted)]">
                当前筛选下暂无待办 ✨
              </div>
            ) : (
              filteredAllItems.map((item) => (
                <div
                  key={item.id}
                  className="group/all nhp-tile rounded-xl px-2.5 py-1.5 flex items-center gap-2 text-xs min-w-0"
                >
                  <button
                    type="button"
                    onClick={() => toggleItem(item.id)}
                    className="w-4 h-4 rounded-[5px] border flex items-center justify-center shrink-0 cursor-pointer"
                    style={
                      item.done
                        ? {
                            background: 'var(--nhp-accent)',
                            borderColor: 'var(--nhp-accent)',
                            color: 'var(--nhp-accent-fg)',
                          }
                        : { borderColor: 'var(--nhp-border-strong)' }
                    }
                  >
                    {item.done && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                  </button>

                  <button
                    type="button"
                    onClick={() => setInspectId(item.id)}
                    title="点击查看完整内容、设日期与闹钟"
                    className={`flex-1 min-w-0 text-left cursor-pointer hover:text-[var(--nhp-accent)] truncate ${
                      item.done
                        ? 'line-through text-[var(--nhp-muted)]'
                        : 'text-[var(--nhp-text)]'
                    }`}
                  >
                    {item.text}
                  </button>

                  {renderScheduleBadge(item)}

                  <select
                    value={item.period}
                    onChange={(e) => updateItem(item.id, { period: e.target.value as AgendaPeriod })}
                    className="px-1.5 py-0.5 rounded-md bg-[var(--nhp-card)] text-[10px] text-[var(--nhp-muted)] outline-none cursor-pointer shrink-0"
                    title="调整到总待办或今日时段"
                  >
                    <option value="backlog">总待办</option>
                    <option value="morning">上午</option>
                    <option value="afternoon">下午</option>
                    <option value="evening">晚上</option>
                  </select>

                  <button
                    type="button"
                    onClick={() => removeItem(item.id)}
                    className="opacity-60 hover:opacity-100 text-[var(--nhp-muted)] hover:text-[var(--nhp-danger)] cursor-pointer shrink-0"
                    aria-label="删除"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* Bottom Progress Bar */}
      <div className="space-y-1 pt-0.5 shrink-0">
        <div className="flex items-center justify-between text-[11px] text-[var(--nhp-muted)]">
          <span>{view === 'today' ? '今日完成进度' : '总待办完成进度'}</span>
          <span className="font-semibold tabular-nums text-[var(--nhp-text)]">
            {doneCount}/{progressItems.length} · {pct}%
          </span>
        </div>
        <div className="h-1.5 w-full rounded-full overflow-hidden nhp-tile">
          <div
            className="h-full rounded-full transition-all duration-300"
            style={{ width: `${pct}%`, background: 'var(--nhp-accent)' }}
          />
        </div>
      </div>

      {/* Full Todo Detail, Date & iOS-Style Alarm Editor Modal */}
      {inspectedItem &&
        createPortal(
          <div
            className="fixed inset-0 z-[60] flex items-center justify-center bg-black/45 backdrop-blur-sm p-4"
            onClick={() => setInspectId(null)}
          >
            <div
              className="nhp-modal w-full max-w-md max-h-[88vh] rounded-3xl overflow-hidden flex flex-col"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between px-5 py-3.5 border-b border-[var(--nhp-border)]">
                <div className="flex items-center gap-2">
                  <span
                    className="text-[11px] font-semibold px-2 py-0.5 rounded-full"
                    style={{ background: 'var(--nhp-accent-soft)', color: 'var(--nhp-accent)' }}
                  >
                    {ALL_PERIOD_LABELS[inspectedItem.period]}
                  </span>
                  <h4 className="text-sm font-bold text-[var(--nhp-text)]">待办详情与提醒</h4>
                </div>
                <button
                  type="button"
                  onClick={() => setInspectId(null)}
                  className="w-7 h-7 rounded-full nhp-tile inline-flex items-center justify-center text-[var(--nhp-muted)] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-5 space-y-3.5 text-xs overflow-y-auto nhp-scroll">
                <label className="block space-y-1">
                  <span className="text-[11px] font-medium text-[var(--nhp-muted)]">
                    待办内容（完整文本，可直接修改）
                  </span>
                  <textarea
                    value={inspectedItem.text}
                    onChange={(e) => updateItem(inspectedItem.id, { text: e.target.value })}
                    rows={3}
                    className="w-full resize-y rounded-xl nhp-tile p-3 text-xs leading-relaxed text-[var(--nhp-text)] break-all whitespace-pre-wrap outline-none nhp-scroll"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="text-[11px] font-medium text-[var(--nhp-muted)]">
                    补充备注（可选）
                  </span>
                  <textarea
                    value={inspectedItem.detail || ''}
                    onChange={(e) => updateItem(inspectedItem.id, { detail: e.target.value })}
                    rows={2}
                    placeholder="添加链接、子步骤或补充说明…"
                    className="w-full resize-none rounded-xl nhp-tile p-2.5 text-xs leading-relaxed text-[var(--nhp-text)] placeholder:text-[var(--nhp-muted)] outline-none"
                  />
                </label>

                {/* iOS Reminders-Style Date & Alarm Block */}
                <div className="nhp-tile rounded-2xl p-3 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-[var(--nhp-text)] flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5 text-[var(--nhp-accent)]" />
                      日期（同步显示到月历卡片）
                    </span>
                    {inspectedItem.dueDate && (
                      <button
                        type="button"
                        onClick={() =>
                          updateItem(inspectedItem.id, {
                            dueDate: undefined,
                            alarmEnabled: false,
                            remindTime: undefined,
                          })
                        }
                        className="text-[11px] text-[var(--nhp-muted)] hover:text-[var(--nhp-danger)] cursor-pointer"
                      >
                        清除日期
                      </button>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {[
                      { label: '今天', val: formatDateISO() },
                      { label: '明天', val: offsetDateISO(1) },
                      { label: '后天', val: offsetDateISO(2) },
                    ].map((opt) => (
                      <button
                        key={opt.label}
                        type="button"
                        onClick={() => updateItem(inspectedItem.id, { dueDate: opt.val })}
                        className="px-2.5 py-1 rounded-lg text-[11px] font-medium cursor-pointer"
                        style={
                          inspectedItem.dueDate === opt.val
                            ? { background: 'var(--nhp-accent)', color: 'var(--nhp-accent-fg)' }
                            : { background: 'var(--nhp-card)', color: 'var(--nhp-text)' }
                        }
                      >
                        {opt.label}
                      </button>
                    ))}
                    <input
                      type="date"
                      value={inspectedItem.dueDate || ''}
                      onChange={(e) =>
                        updateItem(inspectedItem.id, { dueDate: e.target.value || undefined })
                      }
                      className="flex-1 min-w-[125px] px-2.5 py-1 rounded-lg bg-[var(--nhp-card)] border border-[var(--nhp-border)] text-xs text-[var(--nhp-text)] outline-none"
                    />
                  </div>

                  <div className="border-t border-[var(--nhp-border)] pt-2.5 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <Bell className="w-3.5 h-3.5 text-[var(--nhp-accent)]" />
                      <span className="font-semibold text-[var(--nhp-text)]">闹钟提醒</span>
                    </div>

                    <div className="flex items-center gap-2">
                      {inspectedItem.alarmEnabled && (
                        <input
                          type="time"
                          value={inspectedItem.remindTime || '09:00'}
                          onChange={(e) =>
                            updateItem(inspectedItem.id, {
                              remindTime: e.target.value,
                              dueDate: inspectedItem.dueDate || formatDateISO(),
                            })
                          }
                          className="px-2.5 py-1 rounded-lg bg-[var(--nhp-card)] border border-[var(--nhp-border)] text-xs font-semibold tabular-nums text-[var(--nhp-text)] outline-none"
                        />
                      )}

                      {/* iOS-style switch */}
                      <button
                        type="button"
                        role="switch"
                        aria-checked={Boolean(inspectedItem.alarmEnabled)}
                        onClick={() => toggleAlarmOnInspected(inspectedItem)}
                        className="relative w-10 h-5 rounded-full transition-colors cursor-pointer shrink-0"
                        style={{
                          background: inspectedItem.alarmEnabled
                            ? 'var(--nhp-accent)'
                            : 'var(--nhp-border-strong)',
                        }}
                      >
                        <span
                          className="absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-white shadow transition-transform"
                          style={{
                            transform: inspectedItem.alarmEnabled ? 'translateX(20px)' : 'translateX(0)',
                          }}
                        />
                      </button>
                    </div>
                  </div>

                  {inspectedItem.alarmEnabled && (
                    <div className="text-[11px] text-[var(--nhp-muted)] leading-snug">
                      到点自动响铃弹窗提醒；在 Chrome 扩展中即使未打开新标签页也会弹出系统桌面通知。
                    </div>
                  )}
                </div>

                <div className="space-y-1">
                  <span className="text-[11px] font-medium text-[var(--nhp-muted)]">归属时段</span>
                  <div className="grid grid-cols-4 gap-1.5">
                    {(['backlog', 'morning', 'afternoon', 'evening'] as AgendaPeriod[]).map((p) => (
                      <button
                        key={p}
                        type="button"
                        onClick={() => updateItem(inspectedItem.id, { period: p })}
                        className="py-1.5 rounded-xl text-[11px] font-semibold cursor-pointer"
                        style={
                          inspectedItem.period === p
                            ? { background: 'var(--nhp-accent)', color: 'var(--nhp-accent-fg)' }
                            : { background: 'var(--nhp-tile)', color: 'var(--nhp-muted)' }
                        }
                      >
                        {ALL_PERIOD_LABELS[p]}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-[var(--nhp-border)]">
                  <button
                    type="button"
                    onClick={() => removeItem(inspectedItem.id)}
                    className="px-3 py-1.5 rounded-xl text-xs font-medium inline-flex items-center gap-1 cursor-pointer"
                    style={{ color: 'var(--nhp-danger)' }}
                  >
                    <Trash2 className="w-3.5 h-3.5" /> 删除
                  </button>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => toggleItem(inspectedItem.id)}
                      className="px-3 py-1.5 rounded-xl nhp-tile text-xs font-semibold text-[var(--nhp-text)] cursor-pointer"
                    >
                      {inspectedItem.done ? '标为未完成' : '标记已完成'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setInspectId(null)}
                      className="px-4 py-1.5 rounded-xl text-xs font-semibold cursor-pointer"
                      style={{ background: 'var(--nhp-accent)', color: 'var(--nhp-accent-fg)' }}
                    >
                      完成
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};
