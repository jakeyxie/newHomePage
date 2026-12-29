import React, { useMemo, useState } from 'react';
import { Check, Plus, Trash2 } from 'lucide-react';
import { formatDateISO } from '../../data/defaults';
import { useApp } from '../../store/AppContext';

const WEEK_LABELS = ['一', '二', '三', '四', '五', '六', '日'];

function getCurrentWeekDates(): Array<{ iso: string; dayNum: number; label: string; isToday: boolean }> {
  const now = new Date();
  const todayIso = formatDateISO(now);
  const dow = (now.getDay() + 6) % 7; // Monday = 0
  const monday = new Date(now);
  monday.setDate(now.getDate() - dow);

  return WEEK_LABELS.map((label, idx) => {
    const d = new Date(monday);
    d.setDate(monday.getDate() + idx);
    const iso = formatDateISO(d);
    return { iso, dayNum: d.getDate(), label, isToday: iso === todayIso };
  });
}

export const HabitMatrixCard: React.FC = () => {
  const { state, updateData } = useApp();
  const habits = state.data.habits;
  const week = useMemo(() => getCurrentWeekDates(), []);

  const [adding, setAdding] = useState(false);
  const [name, setName] = useState('');
  const [target, setTarget] = useState('每日坚持');

  const stats = useMemo(() => {
    const total = habits.length * 7;
    let checked = 0;
    for (const h of habits) {
      for (const w of week) {
        if (h.checks[w.iso]) checked++;
      }
    }
    const pct = total ? Math.round((checked / total) * 100) : 0;
    return { total, checked, pct };
  }, [habits, week]);

  const toggleCheck = (habitId: string, iso: string) => {
    updateData('habits', (prev) =>
      prev.map((h) =>
        h.id === habitId
          ? { ...h, checks: { ...h.checks, [iso]: !h.checks[iso] } }
          : h
      )
    );
  };

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    updateData('habits', (prev) => [
      ...prev,
      { id: `hb-${Date.now()}`, name: name.trim(), target: target.trim() || '每日', checks: {} },
    ]);
    setName('');
    setAdding(false);
  };

  return (
    <div className="flex flex-col h-full justify-between gap-2.5">
      {/* Top stats bar */}
      <div className="flex items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2">
          <span className="text-lg font-bold tabular-nums" style={{ color: 'var(--nhp-accent)' }}>
            {stats.pct}%
          </span>
          <span className="text-[11px] text-[var(--nhp-muted)] tabular-nums">
            本周已完成 {stats.checked} / {stats.total} 次打卡
          </span>
        </div>
        <button
          type="button"
          onClick={() => setAdding((v) => !v)}
          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold cursor-pointer"
          style={{ background: 'var(--nhp-accent-soft)', color: 'var(--nhp-accent)' }}
        >
          <Plus className="w-3 h-3" /> 新习惯
        </button>
      </div>

      {adding && (
        <form onSubmit={handleAdd} className="nhp-tile rounded-xl p-2 flex items-center gap-2 text-xs">
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="习惯名称（如 喝够 2L 水）"
            className="flex-1 min-w-0 px-2 py-1 rounded-lg bg-[var(--nhp-card)] border border-[var(--nhp-border)] text-[var(--nhp-text)] outline-none"
          />
          <input
            type="text"
            value={target}
            onChange={(e) => setTarget(e.target.value)}
            placeholder="目标"
            className="w-20 px-2 py-1 rounded-lg bg-[var(--nhp-card)] border border-[var(--nhp-border)] text-[var(--nhp-text)] outline-none"
          />
          <button
            type="submit"
            className="px-2.5 py-1 rounded-lg font-semibold cursor-pointer shrink-0"
            style={{ background: 'var(--nhp-accent)', color: 'var(--nhp-accent-fg)' }}
          >
            添加
          </button>
        </form>
      )}

      {/* Matrix Table */}
      <div className="overflow-x-auto nhp-scroll flex-1">
        <div className="min-w-[320px] space-y-1.5">
          {/* Week Header */}
          <div className="grid grid-cols-12 items-center gap-1 text-[11px] text-[var(--nhp-muted)] pb-1">
            <div className="col-span-5">习惯</div>
            {week.map((w) => (
              <div
                key={w.iso}
                className="col-span-1 text-center flex flex-col items-center leading-tight"
                style={w.isToday ? { color: 'var(--nhp-accent)', fontWeight: 700 } : undefined}
              >
                <span>{w.label}</span>
                <span className="text-[10px] tabular-nums opacity-75">{w.dayNum}</span>
              </div>
            ))}
          </div>

          {/* Rows */}
          {habits.map((h) => (
            <div
              key={h.id}
              className="group/hb grid grid-cols-12 items-center gap-1 nhp-tile rounded-xl px-2.5 py-2"
            >
              <div className="col-span-5 flex items-center gap-1.5 min-w-0 pr-1">
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-medium text-[var(--nhp-text)] truncate">{h.name}</div>
                  <div className="text-[10px] text-[var(--nhp-muted)] truncate">{h.target}</div>
                </div>
                <button
                  type="button"
                  onClick={() => updateData('habits', (prev) => prev.filter((x) => x.id !== h.id))}
                  className="opacity-0 group-hover/hb:opacity-100 text-[var(--nhp-muted)] hover:text-[var(--nhp-danger)] cursor-pointer transition-opacity shrink-0"
                  aria-label="删除习惯"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
              {week.map((w) => {
                const checked = Boolean(h.checks[w.iso]);
                return (
                  <div key={w.iso} className="col-span-1 flex justify-center">
                    <button
                      type="button"
                      onClick={() => toggleCheck(h.id, w.iso)}
                      aria-label={`${h.name} ${w.iso}`}
                      className="w-6 h-6 rounded-lg flex items-center justify-center cursor-pointer transition-all active:scale-90"
                      style={
                        checked
                          ? { background: 'var(--nhp-accent)', color: 'var(--nhp-accent-fg)' }
                          : {
                              background: 'var(--nhp-card)',
                              border: w.isToday
                                ? '1.5px solid var(--nhp-accent)'
                                : '1px solid var(--nhp-border)',
                            }
                      }
                    >
                      {checked && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                    </button>
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
