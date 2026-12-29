import React, { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Dices, Loader2, Plus, Search, SlidersHorizontal, Sparkles, X } from 'lucide-react';
import { formatDateISO } from '../../data/defaults';
import {
  calculateNutritionTargets,
  createFoodEntry,
  EMPTY_DAY_MEALS,
  estimateFoodNutritionAI,
  FOOD_CATALOG,
  getAINutritionAdvice,
  MEAL_SLOT_LABELS,
  sumDayNutrition,
  type FoodCatalogItem,
} from '../../services/nutritionService';
import { useApp } from '../../store/AppContext';
import type { DayMeals, FoodEntry, MealSlot } from '../../types';
import { BodyProfileModal } from '../modals/BodyProfileModal';

const WEEK_LABELS = ['一', '二', '三', '四', '五', '六', '日'];
const SLOTS: MealSlot[] = ['breakfast', 'lunch', 'dinner', 'snack'];
const CATEGORIES = ['全部', '高蛋白', '中式正餐', '主食', '蔬果轻食', '饮品加餐'] as const;

function getWeekDates(todayIso: string) {
  const [y, m, d] = todayIso.split('-').map(Number);
  const now = new Date(y || 2026, (m || 1) - 1, d || 1);
  const dow = (now.getDay() + 6) % 7;
  const monday = new Date(now);
  monday.setDate(now.getDate() - dow);

  return WEEK_LABELS.map((label, idx) => {
    const dt = new Date(monday);
    dt.setDate(monday.getDate() + idx);
    const iso = formatDateISO(dt);
    return { iso, dayNum: dt.getDate(), label, isToday: iso === todayIso };
  });
}

export const MealPlannerCard: React.FC = () => {
  const { state, todayIso, aiConfig, updateData } = useApp();
  const profile = state.data.bodyProfile;
  const mealsData = state.data.meals;

  const week = useMemo(() => getWeekDates(todayIso), [todayIso]);
  const [selectedIso, setSelectedIso] = useState(todayIso);
  const [profileOpen, setProfileOpen] = useState(false);

  // Food Picker Modal State
  const [pickerSlot, setPickerSlot] = useState<MealSlot | null>(null);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<(typeof CATEGORIES)[number]>('全部');
  const [servings, setServings] = useState(1);

  // Custom / AI food entry inside picker
  const [customName, setCustomName] = useState('');
  const [customProtein, setCustomProtein] = useState('20');
  const [customCalories, setCustomCalories] = useState('350');
  const [customCarbs, setCustomCarbs] = useState('30');
  const [customFat, setCustomFat] = useState('10');
  const [estimating, setEstimating] = useState(false);
  const [estError, setEstError] = useState('');

  // AI Daily Advice state
  const [adviceBusy, setAdviceBusy] = useState(false);
  const [adviceText, setAdviceText] = useState(mealsData.aiAdvice || '');

  const targets = useMemo(() => calculateNutritionTargets(profile), [profile]);
  const activeDayMeals: DayMeals = mealsData.dailyLogs?.[selectedIso] || EMPTY_DAY_MEALS;
  const totals = useMemo(() => sumDayNutrition(activeDayMeals), [activeDayMeals]);

  const proteinPct = Math.min(100, Math.round((totals.protein / Math.max(1, targets.proteinG)) * 100));
  const proteinGap = Math.max(0, Math.round((targets.proteinG - totals.protein) * 10) / 10);

  const filteredFoods = useMemo(() => {
    const q = search.trim().toLowerCase();
    return FOOD_CATALOG.filter((f) => {
      if (category !== '全部' && f.category !== category) return false;
      if (!q) return true;
      return f.name.toLowerCase().includes(q) || f.category.includes(q);
    });
  }, [search, category]);

  const addFoodToSlot = (slot: MealSlot, entry: FoodEntry) => {
    updateData('meals', (prev) => {
      const existingDay = prev.dailyLogs?.[selectedIso] || {
        breakfast: [],
        lunch: [],
        dinner: [],
        snack: [],
      };
      return {
        ...prev,
        dailyLogs: {
          ...(prev.dailyLogs || {}),
          [selectedIso]: {
            ...existingDay,
            [slot]: [...existingDay[slot], entry],
          },
        },
      };
    });
  };

  const removeFoodFromSlot = (slot: MealSlot, id: string) => {
    updateData('meals', (prev) => {
      const existingDay = prev.dailyLogs?.[selectedIso];
      if (!existingDay) return prev;
      return {
        ...prev,
        dailyLogs: {
          ...(prev.dailyLogs || {}),
          [selectedIso]: {
            ...existingDay,
            [slot]: existingDay[slot].filter((f) => f.id !== id),
          },
        },
      };
    });
  };

  const pickRandomForSlot = (slot: MealSlot) => {
    const candidates = FOOD_CATALOG.filter(
      (f) => f.category === '中式正餐' || f.category === '高蛋白'
    );
    const picked = candidates[Math.floor(Math.random() * candidates.length)];
    if (picked) addFoodToSlot(slot, createFoodEntry(picked, 1));
  };

  const handleAIEstimate = async () => {
    if (!customName.trim()) return;
    setEstimating(true);
    setEstError('');
    try {
      const est = await estimateFoodNutritionAI(aiConfig, customName.trim());
      setCustomName(est.name);
      setCustomProtein(String(est.protein));
      setCustomCalories(String(est.calories));
      setCustomCarbs(String(est.carbs));
      setCustomFat(String(est.fat));
    } catch (err) {
      setEstError(err instanceof Error ? err.message : '估算失败');
    } finally {
      setEstimating(false);
    }
  };

  const handleAddCustom = (e: React.FormEvent) => {
    e.preventDefault();
    if (!pickerSlot || !customName.trim()) return;
    const item: FoodCatalogItem = {
      name: customName.trim(),
      category: '中式正餐',
      unit: '1份',
      protein: Math.max(0, Number(customProtein) || 0),
      calories: Math.max(0, Number(customCalories) || 0),
      carbs: Math.max(0, Number(customCarbs) || 0),
      fat: Math.max(0, Number(customFat) || 0),
    };
    addFoodToSlot(pickerSlot, createFoodEntry(item, servings));
    setCustomName('');
    setPickerSlot(null);
  };

  const handleAdvice = async () => {
    const waterToday = state.data.hydration?.dailyMl?.[todayIso] || 0;
    if (!aiConfig.apiKey.trim()) {
      // Built-in instant smart rule-based coaching when no API key is set!
      const msg =
        proteinGap > 0
          ? `按你 ${profile.heightCm}cm / ${profile.weightKg}kg 推荐，今日还差 ${proteinGap}g 蛋白质（约 ${Math.ceil(
              proteinGap / 23
            )} 份鸡胸肉/蛋白粉，或 2 个鸡蛋 + 1 杯牛奶）。饮水已完成 ${waterToday}/${targets.waterMl}ml。`
          : `🎉 今日蛋白质已达标（${totals.protein}/${targets.proteinG}g）！热量 ${totals.calories}/${targets.caloriesKcal} kcal，注意保持饮水 ${waterToday}/${targets.waterMl}ml。`;
      setAdviceText(msg);
      return;
    }

    setAdviceBusy(true);
    try {
      const tip = await getAINutritionAdvice(aiConfig, profile, targets, totals, waterToday);
      setAdviceText(tip);
      updateData('meals', (prev) => ({ ...prev, aiAdvice: tip, aiAdviceDate: todayIso }));
    } catch (err) {
      setAdviceText(err instanceof Error ? err.message : 'AI 营养建议获取失败');
    } finally {
      setAdviceBusy(false);
    }
  };

  return (
    <div className="flex flex-col h-full justify-between gap-2.5 min-w-0">
      {/* Top Protein Priority Hero Strip */}
      <div className="nhp-tile rounded-xl p-3 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-baseline gap-2 flex-wrap">
            <span className="text-xs font-semibold text-[var(--nhp-text)]">蛋白质摄入</span>
            <span
              className="text-xl font-bold tabular-nums tracking-tight"
              style={{ color: 'var(--nhp-accent)' }}
            >
              {totals.protein}
              <span className="text-xs font-medium text-[var(--nhp-muted)]">
                {' '}
                / {targets.proteinG} g
              </span>
            </span>
            <span
              className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full tabular-nums"
              style={
                proteinGap === 0
                  ? { background: 'var(--nhp-success-soft)', color: 'var(--nhp-success)' }
                  : { background: 'var(--nhp-accent-soft)', color: 'var(--nhp-accent)' }
              }
            >
              {proteinGap === 0 ? '已达标 ✓' : `还差 ${proteinGap}g`}
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => void handleAdvice()}
              disabled={adviceBusy}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold cursor-pointer"
              style={{ background: 'var(--nhp-accent-soft)', color: 'var(--nhp-accent)' }}
              title="根据身高体重和当前摄入生成补蛋白与饮水建议"
            >
              {adviceBusy ? <Loader2 className="w-3 h-3 animate-spin" /> : <Sparkles className="w-3 h-3" />}
              营养建议
            </button>
            <button
              type="button"
              onClick={() => setProfileOpen(true)}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[var(--nhp-card)] text-[11px] font-medium text-[var(--nhp-text)] cursor-pointer"
              title="设置身高、体重、目标以自动推荐营养与饮水"
            >
              <SlidersHorizontal className="w-3 h-3 text-[var(--nhp-accent)]" />
              {profile.heightCm}cm·{profile.weightKg}kg
            </button>
          </div>
        </div>

        {/* Prominent Protein Bar */}
        <div className="h-2 w-full rounded-full bg-[var(--nhp-card)] overflow-hidden">
          <div
            className="h-full rounded-full transition-all duration-300"
            style={{ width: `${proteinPct}%`, background: 'var(--nhp-accent)' }}
          />
        </div>

        {/* Secondary Macro Readouts */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--nhp-muted)] tabular-nums">
          <span>
            热量 <strong className="text-[var(--nhp-text)]">{totals.calories}</strong> /{' '}
            {targets.caloriesKcal} kcal
          </span>
          <div className="flex items-center gap-3">
            <span>
              碳水 <strong className="text-[var(--nhp-text)]">{totals.carbs}</strong>/{targets.carbsG}g
            </span>
            <span>
              脂肪 <strong className="text-[var(--nhp-text)]">{totals.fat}</strong>/{targets.fatG}g
            </span>
          </div>
        </div>

        {adviceText && (
          <div className="text-[11px] leading-snug rounded-lg bg-[var(--nhp-card)] px-2.5 py-1.5 text-[var(--nhp-text)] flex items-start justify-between gap-2">
            <span>{adviceText}</span>
            <button
              type="button"
              onClick={() => setAdviceText('')}
              className="text-[var(--nhp-muted)] cursor-pointer shrink-0"
            >
              <X className="w-3 h-3" />
            </button>
          </div>
        )}
      </div>

      {/* Week Day Strip (Mon - Sun) */}
      <div className="grid grid-cols-7 gap-1">
        {week.map((w) => {
          const active = w.iso === selectedIso;
          const dayInfo = sumDayNutrition(mealsData.dailyLogs?.[w.iso]);
          return (
            <button
              key={w.iso}
              type="button"
              onClick={() => setSelectedIso(w.iso)}
              className="py-1 rounded-xl text-center cursor-pointer transition-colors relative"
              style={
                active
                  ? { background: 'var(--nhp-accent)', color: 'var(--nhp-accent-fg)' }
                  : { background: 'var(--nhp-tile)', color: 'var(--nhp-text)' }
              }
            >
              <div className="text-[10px] opacity-80">周{w.label}</div>
              <div className="text-[11px] font-bold tabular-nums">{w.isToday ? '今' : w.dayNum}</div>
              {dayInfo.count > 0 && !active && (
                <span
                  className="absolute top-1 right-1 w-1.5 h-1.5 rounded-full"
                  style={{ background: 'var(--nhp-accent)' }}
                />
              )}
            </button>
          );
        })}
      </div>

      {/* 4 Multi-Meal Slots (早餐 / 午餐 / 晚餐 / 加餐) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 flex-1 min-h-0">
        {SLOTS.map((slot) => {
          const list = activeDayMeals[slot] || [];
          const slotProtein =
            Math.round(list.reduce((s, f) => s + f.protein * (f.servings || 1), 0) * 10) / 10;
          return (
            <div key={slot} className="nhp-tile rounded-xl p-2 flex flex-col gap-1.5 min-h-[108px] min-w-0">
              <div className="flex items-center justify-between gap-1">
                <div className="flex items-center gap-1 min-w-0">
                  <span className="text-xs font-semibold text-[var(--nhp-text)]">
                    {MEAL_SLOT_LABELS[slot]}
                  </span>
                  <span className="text-[10px] font-semibold tabular-nums text-[var(--nhp-accent)]">
                    {slotProtein}g蛋白
                  </span>
                </div>
                <div className="flex items-center gap-0.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => pickRandomForSlot(slot)}
                    title="随机推荐一道高蛋白餐"
                    className="w-5 h-5 rounded-md inline-flex items-center justify-center text-[var(--nhp-muted)] hover:text-[var(--nhp-accent)] cursor-pointer"
                  >
                    <Dices className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPickerSlot(slot);
                      setSearch('');
                      setServings(1);
                      setEstError('');
                    }}
                    title={`给${MEAL_SLOT_LABELS[slot]}添加食物`}
                    className="w-5 h-5 rounded-md inline-flex items-center justify-center text-[var(--nhp-accent)] bg-[var(--nhp-card)] cursor-pointer"
                  >
                    <Plus className="w-3 h-3" />
                  </button>
                </div>
              </div>

              <div className="space-y-1 flex-1 overflow-y-auto nhp-scroll max-h-[82px]">
                {list.length === 0 ? (
                  <button
                    type="button"
                    onClick={() => setPickerSlot(slot)}
                    className="w-full py-3 text-[11px] text-[var(--nhp-muted)] hover:text-[var(--nhp-text)] text-center cursor-pointer"
                  >
                    + 记食物
                  </button>
                ) : (
                  list.map((entry) => {
                    const p = Math.round(entry.protein * (entry.servings || 1) * 10) / 10;
                    return (
                      <div
                        key={entry.id}
                        className="group/f bg-[var(--nhp-card)] rounded-lg px-2 py-1 flex items-center justify-between gap-1 text-[11px] min-w-0"
                      >
                        <span className="truncate text-[var(--nhp-text)] flex-1 min-w-0">
                          {entry.name}
                          {entry.servings !== 1 ? ` ×${entry.servings}` : ''}
                        </span>
                        <span className="text-[10px] font-semibold tabular-nums text-[var(--nhp-accent)] shrink-0">
                          {p}g
                        </span>
                        <button
                          type="button"
                          onClick={() => removeFoodFromSlot(slot, entry.id)}
                          className="text-[var(--nhp-muted)] hover:text-[var(--nhp-danger)] cursor-pointer shrink-0"
                          aria-label="移除食物"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Shared Body Profile Modal */}
      <BodyProfileModal open={profileOpen} onClose={() => setProfileOpen(false)} />

      {/* Food Picker + AI Estimator Modal */}
      {pickerSlot &&
        createPortal(
          <div
            className="fixed inset-0 z-[60] flex items-center justify-center bg-black/45 backdrop-blur-sm p-3 sm:p-5"
            onClick={() => setPickerSlot(null)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="nhp-modal w-full max-w-xl max-h-[88vh] rounded-3xl overflow-hidden flex flex-col"
            >
              <div className="flex items-center justify-between px-5 py-3.5 border-b border-[var(--nhp-border)]">
                <div>
                  <h4 className="text-sm font-bold text-[var(--nhp-text)]">
                    添加到 {selectedIso} · {MEAL_SLOT_LABELS[pickerSlot]}
                  </h4>
                  <p className="text-[11px] text-[var(--nhp-muted)]">
                    点选内置食物自动算蛋白质与热量，或在下方自定义 / AI 一键估算
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setPickerSlot(null)}
                  className="w-7 h-7 rounded-full nhp-tile inline-flex items-center justify-center text-[var(--nhp-muted)] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-4 space-y-3 overflow-y-auto nhp-scroll flex-1 text-xs">
                {/* Search + Servings */}
                <div className="flex flex-wrap items-center gap-2">
                  <div className="flex-1 min-w-[160px] flex items-center gap-1.5 nhp-tile rounded-xl px-2.5 py-1.5">
                    <Search className="w-3.5 h-3.5 text-[var(--nhp-muted)]" />
                    <input
                      autoFocus
                      type="text"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="搜鸡蛋、鸡胸肉、牛奶、米饭、拉面…"
                      className="w-full bg-transparent text-xs text-[var(--nhp-text)] outline-none"
                    />
                  </div>
                  <div className="flex items-center gap-1 text-[11px]">
                    <span className="text-[var(--nhp-muted)]">份量:</span>
                    {[0.5, 1, 1.5, 2].map((sv) => (
                      <button
                        key={sv}
                        type="button"
                        onClick={() => setServings(sv)}
                        className="px-2 py-1 rounded-lg font-semibold cursor-pointer tabular-nums"
                        style={
                          servings === sv
                            ? { background: 'var(--nhp-accent)', color: 'var(--nhp-accent-fg)' }
                            : { background: 'var(--nhp-tile)', color: 'var(--nhp-text)' }
                        }
                      >
                        ×{sv}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Category Pills */}
                <div className="flex items-center gap-1 overflow-x-auto nhp-scroll pb-0.5">
                  {CATEGORIES.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setCategory(cat)}
                      className="px-2.5 py-1 rounded-lg text-[11px] font-medium whitespace-nowrap cursor-pointer"
                      style={
                        category === cat
                          ? { background: 'var(--nhp-accent-soft)', color: 'var(--nhp-accent)' }
                          : { color: 'var(--nhp-muted)' }
                      }
                    >
                      {cat}
                    </button>
                  ))}
                </div>

                {/* Built-in Food Catalog Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-[210px] overflow-y-auto nhp-scroll pr-1">
                  {filteredFoods.map((f) => (
                    <button
                      key={f.name}
                      type="button"
                      onClick={() => {
                        addFoodToSlot(pickerSlot, createFoodEntry(f, servings));
                        setPickerSlot(null);
                      }}
                      className="nhp-tile rounded-xl px-3 py-2 flex items-center justify-between gap-2 text-left cursor-pointer hover:ring-1"
                      style={{ ['--tw-ring-color' as string]: 'var(--nhp-accent)' }}
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-[var(--nhp-text)] truncate">{f.name}</div>
                        <div className="text-[10px] text-[var(--nhp-muted)] tabular-nums">
                          {f.unit} · {Math.round(f.calories * servings)} kcal
                        </div>
                      </div>
                      <span
                        className="px-2 py-0.5 rounded-full text-[11px] font-bold tabular-nums shrink-0"
                        style={{ background: 'var(--nhp-accent-soft)', color: 'var(--nhp-accent)' }}
                      >
                        蛋白 {Math.round(f.protein * servings * 10) / 10}g
                      </span>
                    </button>
                  ))}
                </div>

                {/* Custom Food + AI Estimate */}
                <form
                  onSubmit={handleAddCustom}
                  className="nhp-tile rounded-2xl p-3 space-y-2.5 border border-[var(--nhp-border)]"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-[var(--nhp-text)]">自定义食物 / AI 一键估算</span>
                    <button
                      type="button"
                      onClick={() => void handleAIEstimate()}
                      disabled={estimating || !customName.trim()}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                      style={{ background: 'var(--nhp-accent-soft)', color: 'var(--nhp-accent)' }}
                    >
                      {estimating ? <Loader2 className="w-3 h-3 animate-spin" /> : <Sparkles className="w-3 h-3" />}
                      AI 估算营养
                    </button>
                  </div>

                  <input
                    type="text"
                    value={customName}
                    onChange={(e) => setCustomName(e.target.value)}
                    placeholder="输入任意菜名，例如：黄焖鸡米饭一碗加卤蛋…"
                    className="w-full px-3 py-2 rounded-xl bg-[var(--nhp-card)] border border-[var(--nhp-border)] text-[var(--nhp-text)] outline-none"
                  />

                  <div className="grid grid-cols-4 gap-1.5">
                    <label className="space-y-0.5">
                      <span className="text-[10px] text-[var(--nhp-accent)] font-semibold">蛋白质(g)</span>
                      <input
                        type="number"
                        step="0.5"
                        value={customProtein}
                        onChange={(e) => setCustomProtein(e.target.value)}
                        className="w-full px-2 py-1.5 rounded-lg bg-[var(--nhp-card)] border border-[var(--nhp-border)] text-[var(--nhp-text)] tabular-nums outline-none"
                      />
                    </label>
                    <label className="space-y-0.5">
                      <span className="text-[10px] text-[var(--nhp-muted)]">热量(kcal)</span>
                      <input
                        type="number"
                        value={customCalories}
                        onChange={(e) => setCustomCalories(e.target.value)}
                        className="w-full px-2 py-1.5 rounded-lg bg-[var(--nhp-card)] border border-[var(--nhp-border)] text-[var(--nhp-text)] tabular-nums outline-none"
                      />
                    </label>
                    <label className="space-y-0.5">
                      <span className="text-[10px] text-[var(--nhp-muted)]">碳水(g)</span>
                      <input
                        type="number"
                        step="0.5"
                        value={customCarbs}
                        onChange={(e) => setCustomCarbs(e.target.value)}
                        className="w-full px-2 py-1.5 rounded-lg bg-[var(--nhp-card)] border border-[var(--nhp-border)] text-[var(--nhp-text)] tabular-nums outline-none"
                      />
                    </label>
                    <label className="space-y-0.5">
                      <span className="text-[10px] text-[var(--nhp-muted)]">脂肪(g)</span>
                      <input
                        type="number"
                        step="0.5"
                        value={customFat}
                        onChange={(e) => setCustomFat(e.target.value)}
                        className="w-full px-2 py-1.5 rounded-lg bg-[var(--nhp-card)] border border-[var(--nhp-border)] text-[var(--nhp-text)] tabular-nums outline-none"
                      />
                    </label>
                  </div>

                  {estError && (
                    <div className="text-[11px]" style={{ color: 'var(--nhp-danger)' }}>
                      {estError}
                    </div>
                  )}

                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={!customName.trim()}
                      className="px-4 py-1.5 rounded-xl font-semibold cursor-pointer disabled:opacity-50"
                      style={{ background: 'var(--nhp-accent)', color: 'var(--nhp-accent-fg)' }}
                    >
                      添加到{MEAL_SLOT_LABELS[pickerSlot]}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};
