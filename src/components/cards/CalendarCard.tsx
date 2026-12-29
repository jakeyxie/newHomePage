import React, { useMemo, useState } from 'react';
import { Bell, Check, ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import { useApp } from '../../store/AppContext';

const DAYS = ['一', '二', '三', '四', '五', '六', '日'];

export const CalendarCard: React.FC = () => {
  const { state, todayIso, updateData } = useApp();

  const [cursor, setCursor] = useState(() => {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), 1);
  });
  const [selectedIso, setSelectedIso] = useState(todayIso);
  const [adding, setAdding] = useState(false);
  const [newText, setNewText] = useState('');
  const [newTime, setNewTime] = useState('');

  // Map every date -> todos & countdowns synced from AppContext
  const daySummaryMap = useMemo(() => {
    const map: Record<
      string,
      { totalTodos: number; undoneTodos: number; hasAlarm: boolean; hasCountdown: boolean }
    > = {};
    const ensure = (iso: string) => {
      if (!map[iso]) {
        map[iso] = { totalTodos: 0, undoneTodos: 0, hasAlarm: false, hasCountdown: false };
      }
      return map[iso];
    };

    for (const item of state.data.agenda) {
      if (!item.dueDate) continue;
      const entry = ensure(item.dueDate);
      entry.totalTodos++;
      if (!item.done) {
        entry.undoneTodos++;
        if (item.alarmEnabled) entry.hasAlarm = true;
      }
    }
    for (const cd of state.data.countdowns) {
      if (!cd.targetDate) continue;
      if (cd.annualRepeat) {
        const md = cd.targetDate.slice(5); // MM-DD
        ensure(`${cursor.getFullYear()}-${md}`).hasCountdown = true;
      } else {
        ensure(cd.targetDate).hasCountdown = true;
      }
    }
    return map;
  }, [state.data.agenda, state.data.countdowns, cursor]);

  const cells = useMemo(() => {
    const year = cursor.getFullYear();
    const month = cursor.getMonth();
    const firstDay = new Date(year, month, 1);
    const startOffset = (firstDay.getDay() + 6) % 7;
    const daysInMonth = new Date(year, month + 1, 0).getDate();

    const list: Array<{ day: number | null; iso: string }> = [];
    for (let i = 0; i < startOffset; i++) list.push({ day: null, iso: `empty-${i}` });
    for (let d = 1; d <= daysInMonth; d++) {
      const iso = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      list.push({ day: d, iso });
    }
    return list;
  }, [cursor]);

  const selectedTodos = useMemo(
    () => state.data.agenda.filter((a) => a.dueDate === selectedIso),
    [state.data.agenda, selectedIso]
  );

  const selectedCountdowns = useMemo(
    () =>
      state.data.countdowns.filter((c) =>
        c.annualRepeat ? c.targetDate.slice(5) === selectedIso.slice(5) : c.targetDate === selectedIso
      ),
    [state.data.countdowns, selectedIso]
  );

  const shiftMonth = (delta: number) => {
    setCursor((prev) => new Date(prev.getFullYear(), prev.getMonth() + delta, 1));
  };

  const handleQuickAddOnDay = (e: React.FormEvent) => {
    e.preventDefault();
    const text = newText.trim();
    if (!text) return;
    const period = selectedIso === todayIso ? 'morning' : 'backlog';
    updateData('agenda', (prev) => [
      {
        id: `ag-${Date.now()}`,
        text,
        period,
        dueDate: selectedIso,
        remindTime: newTime || undefined,
        alarmEnabled: Boolean(newTime),
        done: false,
        createdAt: Date.now(),
      },
      ...prev,
    ]);
    if (newTime && typeof Notification !== 'undefined' && Notification.permission === 'default') {
      void Notification.requestPermission();
    }
    setNewText('');
    setNewTime('');
    setAdding(false);
  };

  const selectedLabel = (() => {
    const parts = selectedIso.split('-');
    const base = parts.length === 3 ? `${Number(parts[1])}月${Number(parts[2])}日` : selectedIso;
    return selectedIso === todayIso ? `${base} · 今天` : base;
  })();

  return (
    <div className="flex flex-col h-full justify-between gap-2">
      {/* Month Header */}
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={() => {
            const d = new Date();
            setCursor(new Date(d.getFullYear(), d.getMonth(), 1));
            setSelectedIso(todayIso);
          }}
          className="text-sm font-bold text-[var(--nhp-text)] tabular-nums cursor-pointer hover:opacity-80"
          title="回到今天"
        >
          {cursor.getFullYear()}年{cursor.getMonth() + 1}月
        </button>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => shiftMonth(-1)}
            className="w-6 h-6 rounded-lg nhp-tile inline-flex items-center justify-center text-[var(--nhp-text)] cursor-pointer"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => shiftMonth(1)}
            className="w-6 h-6 rounded-lg nhp-tile inline-flex items-center justify-center text-[var(--nhp-text)] cursor-pointer"
          >
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Weekdays */}
      <div className="grid grid-cols-7 gap-0.5 text-center text-[10px] font-medium text-[var(--nhp-muted)]">
        {DAYS.map((d) => (
          <div key={d}>{d}</div>
        ))}
      </div>

      {/* Days Grid */}
      <div className="grid grid-cols-7 gap-0.5">
        {cells.map((c) => {
          if (c.day === null) return <div key={c.iso} className="h-7" />;
          const isToday = c.iso === todayIso;
          const isSelected = c.iso === selectedIso;
          const info = daySummaryMap[c.iso];
          const hasUndone = Boolean(info && info.undoneTodos > 0);
          const hasAlarm = Boolean(info && info.hasAlarm);
          const allDone = Boolean(info && info.totalTodos > 0 && info.undoneTodos === 0);
          const hasAny = Boolean(info && (info.totalTodos > 0 || info.hasCountdown));

          return (
            <button
              key={c.iso}
              type="button"
              onClick={() => setSelectedIso(c.iso)}
              title={
                info
                  ? `${c.iso} · ${info.totalTodos} 条待办${info.hasAlarm ? ' (含闹钟)' : ''}`
                  : c.iso
              }
              className="relative h-7 rounded-lg flex items-center justify-center text-xs tabular-nums cursor-pointer transition-colors"
              style={
                isToday
                  ? {
                      background: 'var(--nhp-accent)',
                      color: 'var(--nhp-accent-fg)',
                      fontWeight: 700,
                      boxShadow: isSelected ? '0 0 0 2px var(--nhp-text)' : undefined,
                    }
                  : isSelected
                    ? {
                        background: 'var(--nhp-accent-soft)',
                        color: 'var(--nhp-accent)',
                        fontWeight: 700,
                      }
                    : { color: 'var(--nhp-text)' }
              }
            >
              {c.day}
              {hasAny && (
                <span className="absolute bottom-0.5 flex items-center gap-0.5">
                  <span
                    className="w-1 h-1 rounded-full"
                    style={{
                      background: isToday
                        ? 'var(--nhp-accent-fg)'
                        : hasAlarm
                          ? 'var(--nhp-danger)'
                          : hasUndone
                            ? 'var(--nhp-accent)'
                            : allDone
                              ? 'var(--nhp-success)'
                              : 'var(--nhp-muted)',
                    }}
                  />
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Selected Day Schedule Panel (Synced with Todos & Countdowns) */}
      <div className="nhp-tile rounded-xl p-2 space-y-1.5 border border-[var(--nhp-border)]">
        <div className="flex items-center justify-between gap-2 text-[11px]">
          <span className="font-semibold text-[var(--nhp-text)] tabular-nums">{selectedLabel}</span>
          <button
            type="button"
            onClick={() => setAdding((v) => !v)}
            className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md font-semibold cursor-pointer"
            style={{ background: 'var(--nhp-accent-soft)', color: 'var(--nhp-accent)' }}
          >
            <Plus className="w-3 h-3" /> 新日程
          </button>
        </div>

        {adding && (
          <form onSubmit={handleQuickAddOnDay} className="space-y-1.5 pt-0.5">
            <input
              autoFocus
              type="text"
              value={newText}
              onChange={(e) => setNewText(e.target.value)}
              placeholder="输入当天待办…"
              className="w-full px-2 py-1 rounded-lg bg-[var(--nhp-card)] border border-[var(--nhp-border)] text-xs text-[var(--nhp-text)] outline-none"
            />
            <div className="flex items-center justify-between gap-1.5">
              <label className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-lg bg-[var(--nhp-card)] text-[10px] text-[var(--nhp-muted)]">
                <Bell className="w-3 h-3 text-[var(--nhp-accent)]" />
                <input
                  type="time"
                  value={newTime}
                  onChange={(e) => setNewTime(e.target.value)}
                  className="bg-transparent text-[var(--nhp-text)] outline-none text-[11px]"
                />
              </label>
              <button
                type="submit"
                className="px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer"
                style={{ background: 'var(--nhp-accent)', color: 'var(--nhp-accent-fg)' }}
              >
                添加
              </button>
            </div>
          </form>
        )}

        <div className="max-h-[72px] overflow-y-auto nhp-scroll space-y-1">
          {selectedTodos.map((item) => (
            <div key={item.id} className="flex items-center gap-1.5 text-[11px] min-w-0">
              <button
                type="button"
                onClick={() =>
                  updateData('agenda', (prev) =>
                    prev.map((a) => (a.id === item.id ? { ...a, done: !a.done } : a))
                  )
                }
                className="w-3.5 h-3.5 rounded border flex items-center justify-center shrink-0 cursor-pointer"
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
              <span
                className={`flex-1 min-w-0 truncate ${
                  item.done ? 'line-through text-[var(--nhp-muted)]' : 'text-[var(--nhp-text)]'
                }`}
              >
                {item.text}
              </span>
              {item.alarmEnabled && item.remindTime && (
                <span
                  className="inline-flex items-center gap-0.5 text-[10px] font-semibold tabular-nums shrink-0"
                  style={{ color: 'var(--nhp-accent)' }}
                >
                  <Bell className="w-2.5 h-2.5" />
                  {item.remindTime}
                </span>
              )}
            </div>
          ))}

          {selectedCountdowns.map((cd) => (
            <div key={cd.id} className="flex items-center gap-1.5 text-[11px] text-[var(--nhp-accent)]">
              <span>{cd.emoji}</span>
              <span className="truncate font-medium">倒数日：{cd.title}</span>
            </div>
          ))}

          {selectedTodos.length === 0 && selectedCountdowns.length === 0 && !adding && (
            <div className="text-[11px] text-[var(--nhp-muted)] py-1 text-center">
              当日无待办日程，点「+ 新日程」快速安排
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
