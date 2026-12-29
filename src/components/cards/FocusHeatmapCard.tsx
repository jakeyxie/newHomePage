import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Flame, Plus, Trash2 } from 'lucide-react';
import { formatDateISO } from '../../data/defaults';
import { useApp } from '../../store/AppContext';

interface DayCell {
  iso: string;
  minutes: number;
  inYear: boolean;
  month: number;
}

function buildYearWeeks(year: number, dailyMinutes: Record<string, number>) {
  const jan1 = new Date(year, 0, 1);
  const dec31 = new Date(year, 11, 31);
  // Start on Monday of the week containing Jan 1
  const start = new Date(jan1);
  const jan1Dow = (jan1.getDay() + 6) % 7;
  start.setDate(jan1.getDate() - jan1Dow);

  const weeks: DayCell[][] = [];
  const monthLabels: Array<{ weekIndex: number; label: string }> = [];
  const seenMonths = new Set<number>();

  const cursor = new Date(start);
  let weekIdx = 0;
  while (cursor <= dec31 || cursor.getDay() !== 1) {
    const col: DayCell[] = [];
    for (let d = 0; d < 7; d++) {
      const iso = formatDateISO(cursor);
      const inYear = cursor.getFullYear() === year;
      const month = cursor.getMonth();
      if (inYear && cursor.getDate() <= 7 && !seenMonths.has(month)) {
        seenMonths.add(month);
        monthLabels.push({ weekIndex: weekIdx, label: `${month + 1}月` });
      }
      col.push({
        iso,
        minutes: inYear ? dailyMinutes[iso] || 0 : 0,
        inYear,
        month,
      });
      cursor.setDate(cursor.getDate() + 1);
    }
    weeks.push(col);
    weekIdx++;
    if (weeks.length > 54) break;
  }

  return { weeks, monthLabels };
}

function getLevelStyle(minutes: number, inYear: boolean): React.CSSProperties {
  if (!inYear) return { opacity: 0, pointerEvents: 'none' };
  if (minutes <= 0) return { background: 'var(--nhp-tile)' };
  if (minutes < 25) return { background: 'var(--nhp-accent)', opacity: 0.28 };
  if (minutes < 60) return { background: 'var(--nhp-accent)', opacity: 0.52 };
  if (minutes < 120) return { background: 'var(--nhp-accent)', opacity: 0.78 };
  return { background: 'var(--nhp-accent)', opacity: 1 };
}

export const FocusHeatmapCard: React.FC = () => {
  const { state, logFocusMinutes, clearFocusLog } = useApp();
  const todayIso = formatDateISO();
  const currentYear = new Date().getFullYear();

  const [year, setYear] = useState(currentYear);
  const [selectedIso, setSelectedIso] = useState(todayIso);
  const [adding, setAdding] = useState(false);
  const [manualMinutes, setManualMinutes] = useState(25);
  const [manualLabel, setManualLabel] = useState('深度专注');
  const [manualDate, setManualDate] = useState(todayIso);
  const scrollRef = useRef<HTMLDivElement>(null);

  const dailyMinutes = state.data.focusLog?.dailyMinutes || {};

  const { weeks, monthLabels } = useMemo(
    () => buildYearWeeks(year, dailyMinutes),
    [year, dailyMinutes]
  );

  // Auto-scroll heatmap to the latest weeks on current year
  useEffect(() => {
    if (year === currentYear && scrollRef.current) {
      scrollRef.current.scrollLeft = scrollRef.current.scrollWidth;
    }
  }, [year, currentYear]);

  const stats = useMemo(() => {
    let totalMinutes = 0;
    let activeDays = 0;
    let longestStreak = 0;
    let currentStreak = 0;

    const jan1 = new Date(year, 0, 1);
    const dec31 = new Date(year, 11, 31);
    const d = new Date(jan1);
    while (d <= dec31) {
      const iso = formatDateISO(d);
      const mins = dailyMinutes[iso] || 0;
      if (mins > 0) {
        totalMinutes += mins;
        activeDays++;
        currentStreak++;
        if (currentStreak > longestStreak) longestStreak = currentStreak;
      } else {
        currentStreak = 0;
      }
      d.setDate(d.getDate() + 1);
    }

    const totalHours = (totalMinutes / 60).toFixed(1);
    const avgPerActiveDay = activeDays > 0 ? Math.round(totalMinutes / activeDays) : 0;
    return { totalMinutes, totalHours, activeDays, longestStreak, avgPerActiveDay };
  }, [year, dailyMinutes]);

  const selectedMinutes = dailyMinutes[selectedIso] || 0;

  const handleManualLog = (e: React.FormEvent) => {
    e.preventDefault();
    const mins = Math.max(1, Math.min(720, Number(manualMinutes) || 25));
    logFocusMinutes(mins, manualLabel.trim() || '手动补记', manualDate || todayIso);
    setSelectedIso(manualDate || todayIso);
    setAdding(false);
  };

  return (
    <div className="flex flex-col h-full justify-between gap-2.5">
      {/* Top KPI Row + Year Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 sm:gap-3">
          <div className="flex items-baseline gap-1">
            <span
              className="text-2xl font-bold tabular-nums tracking-tight"
              style={{ color: 'var(--nhp-accent)' }}
            >
              {stats.totalHours}
            </span>
            <span className="text-[11px] text-[var(--nhp-muted)]">小时 / {year}年</span>
          </div>

          <div className="flex items-center gap-1.5 text-[11px] text-[var(--nhp-muted)]">
            <span className="nhp-tile px-2 py-0.5 rounded-full tabular-nums">
              专注 <strong className="text-[var(--nhp-text)]">{stats.activeDays}</strong> 天
            </span>
            <span className="nhp-tile px-2 py-0.5 rounded-full tabular-nums inline-flex items-center gap-1">
              <Flame className="w-3 h-3" style={{ color: 'var(--nhp-accent)' }} />
              最长连胜 <strong className="text-[var(--nhp-text)]">{stats.longestStreak}</strong> 天
            </span>
            <span className="hidden sm:inline-block nhp-tile px-2 py-0.5 rounded-full tabular-nums">
              日均 <strong className="text-[var(--nhp-text)]">{stats.avgPerActiveDay}</strong> 分钟
            </span>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => {
              setManualDate(selectedIso);
              setAdding((v) => !v);
            }}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold cursor-pointer"
            style={{ background: 'var(--nhp-accent-soft)', color: 'var(--nhp-accent)' }}
          >
            <Plus className="w-3 h-3" /> 补记
          </button>
          <button
            type="button"
            onClick={() => setYear((y) => y - 1)}
            className="w-6 h-6 rounded-lg nhp-tile inline-flex items-center justify-center text-[var(--nhp-text)] cursor-pointer"
            title="上一年"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
          </button>
          <span className="text-xs font-semibold tabular-nums px-1 text-[var(--nhp-text)]">
            {year}
          </span>
          <button
            type="button"
            onClick={() => setYear((y) => Math.min(currentYear + 1, y + 1))}
            className="w-6 h-6 rounded-lg nhp-tile inline-flex items-center justify-center text-[var(--nhp-text)] cursor-pointer"
            title="下一年"
          >
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Inline Manual Focus Entry Form */}
      {adding && (
        <form
          onSubmit={handleManualLog}
          className="nhp-tile rounded-xl p-2.5 flex flex-wrap items-center gap-2 text-xs"
        >
          <input
            type="date"
            value={manualDate}
            onChange={(e) => setManualDate(e.target.value)}
            className="px-2 py-1 rounded-lg bg-[var(--nhp-card)] border border-[var(--nhp-border)] text-[var(--nhp-text)] outline-none"
          />
          <div className="flex items-center gap-1">
            {[15, 25, 45, 60].map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setManualMinutes(m)}
                className="px-2 py-1 rounded-lg text-[11px] font-medium cursor-pointer"
                style={
                  manualMinutes === m
                    ? { background: 'var(--nhp-accent)', color: 'var(--nhp-accent-fg)' }
                    : { background: 'var(--nhp-card)', color: 'var(--nhp-muted)' }
                }
              >
                {m}m
              </button>
            ))}
            <input
              type="number"
              min={1}
              max={720}
              value={manualMinutes}
              onChange={(e) => setManualMinutes(Number(e.target.value))}
              className="w-14 px-2 py-1 rounded-lg bg-[var(--nhp-card)] border border-[var(--nhp-border)] text-[var(--nhp-text)] outline-none tabular-nums"
            />
          </div>
          <input
            type="text"
            value={manualLabel}
            onChange={(e) => setManualLabel(e.target.value)}
            placeholder="专注事项（如 读书 / 刷题）"
            className="flex-1 min-w-[110px] px-2 py-1 rounded-lg bg-[var(--nhp-card)] border border-[var(--nhp-border)] text-[var(--nhp-text)] outline-none"
          />
          <button
            type="submit"
            className="px-3 py-1 rounded-lg text-[11px] font-semibold cursor-pointer"
            style={{ background: 'var(--nhp-accent)', color: 'var(--nhp-accent-fg)' }}
          >
            记入全年
          </button>
        </form>
      )}

      {/* Full-Year 52-Week Heatmap Grid */}
      <div className="flex items-start gap-1.5 min-w-0">
        {/* Weekday labels */}
        <div className="grid grid-rows-7 gap-[3px] pt-[18px] text-[9px] text-[var(--nhp-muted)] shrink-0 leading-[11px]">
          <span>一</span>
          <span></span>
          <span>三</span>
          <span></span>
          <span>五</span>
          <span></span>
          <span>日</span>
        </div>

        {/* Scrollable 52-week columns */}
        <div ref={scrollRef} className="overflow-x-auto nhp-scroll pb-1 flex-1 min-w-0">
          <div className="inline-block min-w-max">
            {/* Month labels positioned over columns */}
            <div className="relative h-4 mb-0.5 text-[10px] text-[var(--nhp-muted)]">
              {monthLabels.map((m) => (
                <span
                  key={`${year}-${m.label}`}
                  className="absolute top-0 whitespace-nowrap"
                  style={{ left: `${m.weekIndex * 14}px` }}
                >
                  {m.label}
                </span>
              ))}
            </div>

            <div className="flex gap-[3px]">
              {weeks.map((week, wIdx) => (
                <div key={wIdx} className="grid grid-rows-7 gap-[3px]">
                  {week.map((day) => {
                    const isSelected = day.inYear && day.iso === selectedIso;
                    const isToday = day.inYear && day.iso === todayIso;
                    return (
                      <button
                        key={day.iso}
                        type="button"
                        disabled={!day.inYear}
                        onClick={() => day.inYear && setSelectedIso(day.iso)}
                        onMouseEnter={() => day.inYear && setSelectedIso(day.iso)}
                        title={
                          day.inYear
                            ? `${day.iso} · ${day.minutes > 0 ? `专注 ${day.minutes} 分钟` : '暂无记录'}`
                            : ''
                        }
                        className="w-[11px] h-[11px] rounded-[3px] cursor-pointer transition-transform hover:scale-125"
                        style={{
                          ...getLevelStyle(day.minutes, day.inYear),
                          outline: isSelected
                            ? '1.5px solid var(--nhp-text)'
                            : isToday
                              ? '1px solid var(--nhp-accent)'
                              : 'none',
                          outlineOffset: '0.5px',
                        }}
                      />
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Selected Day Info + Intensity Legend */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--nhp-muted)] pt-0.5">
        <div className="flex items-center gap-2 min-w-0">
          <span className="tabular-nums text-[var(--nhp-text)] font-medium">{selectedIso}</span>
          <span>
            {selectedMinutes > 0
              ? `共专注 ${selectedMinutes} 分钟（≈ ${Math.max(1, Math.round(selectedMinutes / 25))} 轮番茄）`
              : '当日暂无专注记录'}
          </span>
          {stats.totalMinutes > 0 && (
            <button
              type="button"
              onClick={() => {
                if (window.confirm('确定清空所有年度专注记录从零开始统计吗？')) {
                  clearFocusLog();
                }
              }}
              className="text-[10px] opacity-60 hover:opacity-100 hover:text-[var(--nhp-danger)] inline-flex items-center gap-0.5 cursor-pointer"
              title="清空记录（例如清掉演示数据从零开始）"
            >
              <Trash2 className="w-3 h-3" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <span>少</span>
          {[0, 15, 45, 90, 150].map((v) => (
            <span
              key={v}
              className="w-[10px] h-[10px] rounded-[2.5px] inline-block"
              style={getLevelStyle(v, true)}
            />
          ))}
          <span>多</span>
        </div>
      </div>
    </div>
  );
};
