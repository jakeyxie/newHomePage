import React, { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  BarChart3,
  BookMarked,
  Check,
  CopyPlus,
  Flame,
  Scale,
  Sparkles,
  TrendingUp,
  X,
} from 'lucide-react';
import {
  rangeLabelText,
  summarizeDietHistory,
  type ExportRangeKey,
} from '../../services/aiReportExport';
import { calculateNutritionTargets, MEAL_SLOT_LABELS } from '../../services/nutritionService';
import { useApp } from '../../store/AppContext';
import type { DayMeals, MealSlot } from '../../types';

interface MealMemoryModalProps {
  open: boolean;
  onClose: () => void;
  onOpenAIExport: () => void;
  onJumpToDate?: (iso: string) => void;
}

const RANGES: ExportRangeKey[] = ['7d', '30d', '90d', 'all'];
const SLOTS: MealSlot[] = ['breakfast', 'lunch', 'dinner', 'snack'];

export const MealMemoryModal: React.FC<MealMemoryModalProps> = ({
  open,
  onClose,
  onOpenAIExport,
  onJumpToDate,
}) => {
  const { state, todayIso, updateData } = useApp();
  const [range, setRange] = useState<ExportRangeKey>('30d');
  const [weightInput, setWeightInput] = useState('');
  const [copiedDay, setCopiedDay] = useState<string | null>(null);

  const targets = useMemo(
    () => calculateNutritionTargets(state.data.bodyProfile),
    [state.data.bodyProfile]
  );

  const summary = useMemo(
    () => summarizeDietHistory(state, range, todayIso),
    [state, range, todayIso]
  );

  const avgHydrationMl = useMemo(() => {
    const dates = summary.dailyRecords.map((r) => r.date);
    if (dates.length === 0) return 0;
    const vals = dates
      .map((d) => state.data.hydration?.dailyMl?.[d] || 0)
      .filter((v) => v > 0);
    if (vals.length === 0) return 0;
    return Math.round(vals.reduce((a, b) => a + b, 0) / vals.length);
  }, [summary.dailyRecords, state.data.hydration]);

  if (!open) return null;

  const weightLog = [...(state.data.meals?.weightLog || [])].sort((a, b) =>
    a.date.localeCompare(b.date)
  );
  const dietNote = state.data.meals?.dietMemoryNote || '';

  const chartDays = [...summary.dailyRecords].slice(0, 21).reverse();
  const chartMaxP = Math.max(targets.proteinG * 1.15, ...chartDays.map((d) => d.protein), 60);

  const handleAddWeight = (e: React.FormEvent) => {
    e.preventDefault();
    const w = Math.round(Number(weightInput) * 10) / 10;
    if (!w || w < 25 || w > 250) return;
    updateData('meals', (prev) => {
      const rest = (prev.weightLog || []).filter((x) => x.date !== todayIso);
      return {
        ...prev,
        weightLog: [...rest, { date: todayIso, weightKg: w }].sort((a, b) =>
          a.date.localeCompare(b.date)
        ),
      };
    });
    updateData('bodyProfile', (prev) => ({ ...prev, weightKg: w }));
    setWeightInput('');
  };

  const handleReuseDayToToday = (sourceDate: string, meals: DayMeals) => {
    const cloneSlot = (list: DayMeals[MealSlot]) =>
      (list || []).map((f, idx) => ({
        ...f,
        id: `fd-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 5)}`,
      }));
    updateData('meals', (prev) => ({
      ...prev,
      dailyLogs: {
        ...(prev.dailyLogs || {}),
        [todayIso]: {
          breakfast: cloneSlot(meals.breakfast),
          lunch: cloneSlot(meals.lunch),
          dinner: cloneSlot(meals.dinner),
          snack: cloneSlot(meals.snack),
        },
      },
    }));
    setCopiedDay(sourceDate);
    window.setTimeout(() => setCopiedDay(null), 1800);
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[65] flex items-center justify-center bg-black/50 backdrop-blur-sm p-3 sm:p-5"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="nhp-modal w-full max-w-4xl max-h-[90vh] rounded-3xl flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-4 border-b border-[var(--nhp-border)]">
          <div>
            <h3 className="text-base font-bold text-[var(--nhp-text)] flex items-center gap-2">
              <BookMarked className="w-4 h-4 text-[var(--nhp-accent)]" />
              长期饮食记忆与营养档案
            </h3>
            <p className="text-xs text-[var(--nhp-muted)] mt-0.5">
              永久保留每日餐单与营养趋势，记录长期偏好与体重变化，随时喂给 AI 深度分析
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenAIExport();
              }}
              className="px-3 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              style={{ background: 'var(--nhp-accent)', color: 'var(--nhp-accent-fg)' }}
            >
              <Sparkles className="w-3.5 h-3.5" /> 导出给 AI 分析
            </button>
            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 rounded-full nhp-tile inline-flex items-center justify-center text-[var(--nhp-muted)] hover:text-[var(--nhp-text)] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto nhp-scroll p-5 space-y-5 text-xs">
          {/* Range Pills */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex items-center gap-1 nhp-tile p-1 rounded-xl">
              {RANGES.map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setRange(r)}
                  className="px-3 py-1 rounded-lg font-semibold cursor-pointer"
                  style={
                    range === r
                      ? { background: 'var(--nhp-card)', color: 'var(--nhp-accent)' }
                      : { color: 'var(--nhp-muted)' }
                  }
                >
                  {rangeLabelText(r)}
                </button>
              ))}
            </div>
            <span className="text-[11px] text-[var(--nhp-muted)] tabular-nums">
              当前目标：蛋白质 {targets.proteinG}g · 热量 {targets.caloriesKcal}kcal · 饮水 {targets.waterMl}ml
            </span>
          </div>

          {/* KPI Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
            <div className="nhp-tile rounded-2xl p-3">
              <div className="text-[11px] text-[var(--nhp-muted)]">已记录天数</div>
              <div className="text-xl font-bold tabular-nums text-[var(--nhp-text)] mt-0.5">
                {summary.daysLogged} <span className="text-xs font-normal text-[var(--nhp-muted)]">天</span>
              </div>
            </div>
            <div className="nhp-tile rounded-2xl p-3">
              <div className="text-[11px] text-[var(--nhp-muted)]">蛋白达标率</div>
              <div className="text-xl font-bold tabular-nums mt-0.5" style={{ color: 'var(--nhp-accent)' }}>
                {summary.proteinHitRate}%
              </div>
              <div className="text-[10px] text-[var(--nhp-muted)]">{summary.proteinGoalDays} 天达标</div>
            </div>
            <div className="nhp-tile rounded-2xl p-3">
              <div className="text-[11px] text-[var(--nhp-muted)]">日均蛋白质</div>
              <div className="text-xl font-bold tabular-nums text-[var(--nhp-text)] mt-0.5">
                {summary.avgProtein}
                <span className="text-xs font-normal text-[var(--nhp-muted)]"> g</span>
              </div>
            </div>
            <div className="nhp-tile rounded-2xl p-3">
              <div className="text-[11px] text-[var(--nhp-muted)]">日均热量</div>
              <div className="text-xl font-bold tabular-nums text-[var(--nhp-text)] mt-0.5">
                {summary.avgCalories}
                <span className="text-xs font-normal text-[var(--nhp-muted)]"> kcal</span>
              </div>
              <div className="text-[10px] text-[var(--nhp-muted)] tabular-nums">
                碳{summary.avgCarbs}g · 脂{summary.avgFat}g
              </div>
            </div>
            <div className="nhp-tile rounded-2xl p-3">
              <div className="text-[11px] text-[var(--nhp-muted)]">同期日均饮水</div>
              <div className="text-xl font-bold tabular-nums text-[var(--nhp-text)] mt-0.5">
                {avgHydrationMl}
                <span className="text-xs font-normal text-[var(--nhp-muted)]"> ml</span>
              </div>
            </div>
          </div>

          {/* Protein Trend Bar Chart + Top 10 Frequent Foods */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-7 nhp-tile rounded-2xl p-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="font-bold text-[var(--nhp-text)] flex items-center gap-1.5">
                  <BarChart3 className="w-4 h-4 text-[var(--nhp-accent)]" />
                  每日蛋白质摄入趋势（绿色 = 达标）
                </span>
                <span className="text-[10px] text-[var(--nhp-muted)]">
                  目标线 {targets.proteinG}g
                </span>
              </div>

              {chartDays.length === 0 ? (
                <div className="h-32 flex items-center justify-center text-[var(--nhp-muted)]">
                  该时间段内暂无饮食记录
                </div>
              ) : (
                <div className="relative h-36 pt-3 flex items-end gap-1.5">
                  {/* Target dashed line */}
                  <div
                    className="absolute left-0 right-0 border-t border-dashed border-[var(--nhp-accent)]/60 pointer-events-none"
                    style={{
                      bottom: `${Math.min(92, Math.round((targets.proteinG / chartMaxP) * 100))}%`,
                    }}
                  />
                  {chartDays.map((d) => {
                    const hPct = Math.max(8, Math.min(100, Math.round((d.protein / chartMaxP) * 100)));
                    const hit = d.protein >= targets.proteinG * 0.95;
                    return (
                      <div
                        key={d.date}
                        className="flex-1 min-w-0 h-full flex flex-col items-center justify-end gap-1"
                        title={`${d.date}: 蛋白 ${d.protein}g / 热量 ${d.calories}kcal`}
                      >
                        <span className="text-[9px] tabular-nums text-[var(--nhp-muted)]">
                          {Math.round(d.protein)}
                        </span>
                        <div
                          className="w-full max-w-[26px] rounded-t-md transition-all"
                          style={{
                            height: `${hPct}%`,
                            background: hit ? 'var(--nhp-success)' : 'var(--nhp-accent)',
                          }}
                        />
                        <span className="text-[9px] tabular-nums text-[var(--nhp-muted)]">
                          {d.date.slice(5)}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="lg:col-span-5 nhp-tile rounded-2xl p-4 space-y-2.5">
              <div className="font-bold text-[var(--nhp-text)] flex items-center gap-1.5">
                <Flame className="w-4 h-4 text-[var(--nhp-accent)]" />
                高频常吃食物 Top {Math.min(10, summary.topFoods.length || 0)}
              </div>
              {summary.topFoods.length === 0 ? (
                <div className="py-8 text-center text-[var(--nhp-muted)]">
                  记录几天餐单后，自动帮你汇总最常吃的食物排行
                </div>
              ) : (
                <div className="space-y-1.5 max-h-40 overflow-y-auto nhp-scroll pr-1">
                  {summary.topFoods.map((f, idx) => (
                    <div
                      key={f.name}
                      className="bg-[var(--nhp-card)] rounded-xl px-2.5 py-1.5 flex items-center justify-between gap-2"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="w-5 h-5 rounded-md text-[10px] font-bold flex items-center justify-center shrink-0"
                          style={{
                            background: idx < 3 ? 'var(--nhp-accent-soft)' : 'var(--nhp-tile)',
                            color: idx < 3 ? 'var(--nhp-accent)' : 'var(--nhp-muted)',
                          }}
                        >
                          {idx + 1}
                        </span>
                        <span className="font-medium text-[var(--nhp-text)] truncate">{f.name}</span>
                      </div>
                      <span className="text-[10px] tabular-nums text-[var(--nhp-muted)] shrink-0">
                        {f.count}次 · 累计{f.totalProtein}g蛋白
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Long-term Diet Memory Note + Body Weight Log */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-7 nhp-tile rounded-2xl p-4 space-y-2">
              <div className="font-bold text-[var(--nhp-text)]">
                长期饮食记忆备注（自动同步三端 & 喂给 AI 分析）
              </div>
              <textarea
                value={dietNote}
                onChange={(e) =>
                  updateData('meals', (prev) => ({ ...prev, dietMemoryNote: e.target.value }))
                }
                rows={3}
                placeholder="例如：正在维持体态并提升肌肉量，平时外卖为主，偏爱鸡腿肉和牛肉，不太喝纯牛奶，希望晚餐少碳水高蛋白…"
                className="w-full resize-none rounded-xl bg-[var(--nhp-card)] border border-[var(--nhp-border)] p-2.5 text-xs text-[var(--nhp-text)] placeholder:text-[var(--nhp-muted)] outline-none leading-relaxed"
              />
            </div>

            <div className="lg:col-span-5 nhp-tile rounded-2xl p-4 space-y-2.5">
              <div className="font-bold text-[var(--nhp-text)] flex items-center gap-1.5">
                <Scale className="w-4 h-4 text-[var(--nhp-accent)]" />
                体重长期记录（当前 {state.data.bodyProfile.weightKg} kg）
              </div>
              <form onSubmit={handleAddWeight} className="flex items-center gap-1.5">
                <input
                  type="number"
                  step="0.1"
                  min={25}
                  max={250}
                  value={weightInput}
                  onChange={(e) => setWeightInput(e.target.value)}
                  placeholder={`记录今日 (${todayIso}) 体重 kg`}
                  className="flex-1 px-2.5 py-1.5 rounded-xl bg-[var(--nhp-card)] border border-[var(--nhp-border)] text-xs text-[var(--nhp-text)] outline-none tabular-nums"
                />
                <button
                  type="submit"
                  className="px-3 py-1.5 rounded-xl font-semibold cursor-pointer"
                  style={{ background: 'var(--nhp-accent)', color: 'var(--nhp-accent-fg)' }}
                >
                  记一笔
                </button>
              </form>
              {weightLog.length === 0 ? (
                <div className="text-[11px] text-[var(--nhp-muted)]">
                  记录每次称重，AI 分析时可结合饮食摄入自动评估增减重效果。
                </div>
              ) : (
                <div className="flex flex-wrap gap-1.5 max-h-20 overflow-y-auto nhp-scroll">
                  {weightLog.slice(-8).map((w) => (
                    <span
                      key={w.date}
                      className="px-2 py-1 rounded-lg bg-[var(--nhp-card)] text-[10px] tabular-nums text-[var(--nhp-text)] inline-flex items-center gap-1"
                    >
                      <TrendingUp className="w-2.5 h-2.5 text-[var(--nhp-accent)]" />
                      {w.date.slice(5)}: <strong>{w.weightKg}kg</strong>
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Complete Historical Meals Timeline */}
          <div className="space-y-2.5">
            <div className="font-bold text-[var(--nhp-text)]">
              历史饮食完整时间轴（共 {summary.dailyRecords.length} 天）
            </div>
            {summary.dailyRecords.length === 0 ? (
              <div className="nhp-tile rounded-2xl py-8 text-center text-[var(--nhp-muted)]">
                暂无历史饮食记录
              </div>
            ) : (
              <div className="space-y-2 max-h-72 overflow-y-auto nhp-scroll pr-1">
                {summary.dailyRecords.map((r) => {
                  const hit = r.protein >= targets.proteinG * 0.95;
                  return (
                    <div key={r.date} className="nhp-tile rounded-2xl p-3 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              onJumpToDate?.(r.date);
                              onClose();
                            }}
                            className="font-bold text-[var(--nhp-text)] hover:text-[var(--nhp-accent)] tabular-nums cursor-pointer"
                            title="跳到该日期查看或编辑"
                          >
                            {r.date}
                          </button>
                          <span
                            className="px-2 py-0.5 rounded-full text-[10px] font-semibold tabular-nums"
                            style={
                              hit
                                ? { background: 'var(--nhp-success-soft)', color: 'var(--nhp-success)' }
                                : { background: 'var(--nhp-accent-soft)', color: 'var(--nhp-accent)' }
                            }
                          >
                            蛋白 {r.protein}g {hit ? '✓' : ''}
                          </span>
                          <span className="text-[11px] text-[var(--nhp-muted)] tabular-nums">
                            {r.calories} kcal · 碳{r.carbs}g 脂{r.fat}g
                          </span>
                        </div>

                        {r.date !== todayIso && (
                          <button
                            type="button"
                            onClick={() => handleReuseDayToToday(r.date, r.meals)}
                            className="px-2.5 py-1 rounded-lg bg-[var(--nhp-card)] text-[11px] font-medium text-[var(--nhp-text)] hover:text-[var(--nhp-accent)] inline-flex items-center gap-1 cursor-pointer"
                          >
                            {copiedDay === r.date ? (
                              <>
                                <Check className="w-3 h-3 text-[var(--nhp-success)]" /> 已复制到今天
                              </>
                            ) : (
                              <>
                                <CopyPlus className="w-3 h-3" /> 复用到今天
                              </>
                            )}
                          </button>
                        )}
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-1.5 text-[11px]">
                        {SLOTS.map((sl) => {
                          const list = r.meals[sl] || [];
                          if (list.length === 0) return null;
                          return (
                            <div key={sl} className="bg-[var(--nhp-card)] rounded-xl px-2.5 py-1.5">
                              <div className="text-[10px] font-semibold text-[var(--nhp-muted)] mb-0.5">
                                {MEAL_SLOT_LABELS[sl]}
                              </div>
                              <div className="text-[var(--nhp-text)] leading-snug">
                                {list
                                  .map(
                                    (f) =>
                                      `${f.name}${f.servings !== 1 ? `×${f.servings}` : ''}(${
                                        Math.round(f.protein * (f.servings || 1) * 10) / 10
                                      }g)`
                                  )
                                  .join('、')}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};
