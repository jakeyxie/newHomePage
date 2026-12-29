import React, { useMemo, useState } from 'react';
import { AlertTriangle, Check, Plus, Trash2 } from 'lucide-react';
import { formatDateISO } from '../../data/defaults';
import { useApp } from '../../store/AppContext';

function daysSince(dateStr: string): number {
  const start = new Date(`${dateStr}T00:00:00`).getTime();
  const today = new Date(`${formatDateISO()}T00:00:00`).getTime();
  if (Number.isNaN(start)) return 0;
  return Math.max(0, Math.round((today - start) / 86400000));
}

export const FollowUpCard: React.FC = () => {
  const { state, updateData } = useApp();
  const [adding, setAdding] = useState(false);
  const [person, setPerson] = useState('');
  const [topic, setTopic] = useState('');
  const [dueDays, setDueDays] = useState(3);

  const items = state.data.followUps;

  const sorted = useMemo(() => {
    return [...items]
      .filter((i) => !i.done)
      .map((i) => {
        const waited = daysSince(i.sinceDate);
        const overdue = waited - i.dueDays;
        return { ...i, waited, overdue };
      })
      .sort((a, b) => b.overdue - a.overdue);
  }, [items]);

  const overdueCount = sorted.filter((i) => i.overdue > 0).length;

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!person.trim() || !topic.trim()) return;
    updateData('followUps', (prev) => [
      {
        id: `fu-${Date.now()}`,
        person: person.trim(),
        topic: topic.trim(),
        sinceDate: formatDateISO(),
        dueDays: Math.max(1, Number(dueDays) || 3),
        done: false,
      },
      ...prev,
    ]);
    setPerson('');
    setTopic('');
    setAdding(false);
  };

  return (
    <div className="flex flex-col h-full gap-2.5">
      {/* Top Meta Bar */}
      <div className="flex items-center justify-between text-xs">
        <div className="flex items-center gap-2 text-[var(--nhp-muted)]">
          <span>等 {sorted.length} 项</span>
          {overdueCount > 0 && (
            <span
              className="px-2 py-0.5 rounded-full text-[11px] font-semibold"
              style={{ background: 'var(--nhp-danger-soft)', color: 'var(--nhp-danger)' }}
            >
              逾期 {overdueCount}
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={() => setAdding((v) => !v)}
          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold cursor-pointer"
          style={{ background: 'var(--nhp-accent-soft)', color: 'var(--nhp-accent)' }}
        >
          <Plus className="w-3 h-3" /> 记一笔
        </button>
      </div>

      {adding && (
        <form onSubmit={handleAdd} className="nhp-tile rounded-xl p-2.5 space-y-2 text-xs">
          <div className="grid grid-cols-3 gap-1.5">
            <input
              type="text"
              value={person}
              onChange={(e) => setPerson(e.target.value)}
              placeholder="对方称呼"
              className="col-span-2 px-2 py-1.5 rounded-lg bg-[var(--nhp-card)] border border-[var(--nhp-border)] text-[var(--nhp-text)] outline-none"
            />
            <input
              type="number"
              min={1}
              max={60}
              value={dueDays}
              onChange={(e) => setDueDays(Number(e.target.value))}
              title="预期几天回复"
              className="px-2 py-1.5 rounded-lg bg-[var(--nhp-card)] border border-[var(--nhp-border)] text-[var(--nhp-text)] outline-none tabular-nums"
            />
          </div>
          <input
            type="text"
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            placeholder="在等什么事项？"
            className="w-full px-2 py-1.5 rounded-lg bg-[var(--nhp-card)] border border-[var(--nhp-border)] text-[var(--nhp-text)] outline-none"
          />
          <div className="flex justify-end gap-1.5">
            <button
              type="button"
              onClick={() => setAdding(false)}
              className="px-2 py-1 text-[11px] text-[var(--nhp-muted)] cursor-pointer"
            >
              取消
            </button>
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

      {/* List */}
      <div className="space-y-2 flex-1 overflow-y-auto nhp-scroll max-h-[195px]">
        {sorted.length === 0 ? (
          <div className="py-10 text-center text-xs text-[var(--nhp-muted)]">
            目前没有卡住的等待事项 ✨
          </div>
        ) : (
          sorted.map((item) => {
            const isOverdue = item.overdue > 0;
            return (
              <div
                key={item.id}
                className="nhp-tile rounded-xl p-2.5 flex items-start justify-between gap-2"
                style={
                  isOverdue
                    ? { boxShadow: 'inset 3px 0 0 var(--nhp-danger)' }
                    : undefined
                }
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-xs font-semibold text-[var(--nhp-text)]">
                      {item.person}
                    </span>
                    {isOverdue ? (
                      <span
                        className="inline-flex items-center gap-0.5 text-[10px] font-semibold px-1.5 py-0.5 rounded-full"
                        style={{ background: 'var(--nhp-danger-soft)', color: 'var(--nhp-danger)' }}
                      >
                        <AlertTriangle className="w-2.5 h-2.5" /> 逾期 {item.overdue} 天
                      </span>
                    ) : (
                      <span className="text-[10px] text-[var(--nhp-muted)] tabular-nums">
                        已等 {item.waited} 天
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-[var(--nhp-muted)] mt-0.5 truncate">
                    {item.topic}
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      updateData('followUps', (prev) =>
                        prev.map((f) => (f.id === item.id ? { ...f, done: true } : f))
                      )
                    }
                    title="已收到回复"
                    className="w-6 h-6 rounded-lg bg-[var(--nhp-card)] inline-flex items-center justify-center text-[var(--nhp-success)] cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      updateData('followUps', (prev) => prev.filter((f) => f.id !== item.id))
                    }
                    title="删除"
                    className="w-6 h-6 rounded-lg inline-flex items-center justify-center text-[var(--nhp-muted)] hover:text-[var(--nhp-danger)] cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
