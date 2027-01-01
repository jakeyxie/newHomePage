import React, { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  BookMarked,
  ChevronLeft,
  ChevronRight,
  Dices,
  Download,
  Loader2,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Sparkles,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { formatDateISO } from '../../data/defaults';
import {
  calculateNutritionTargets,
  createDefaultFoodLibrary,
  createFoodEntry,
  EMPTY_DAY_MEALS,
  estimateFoodNutritionAI,
  getAINutritionAdvice,
  MEAL_SLOT_LABELS,
  sumDayNutrition,
} from '../../services/nutritionService';
import { useApp } from '../../store/AppContext';
import type { DayMeals, FoodCategory, FoodEntry, FoodLibraryItem, MealSlot } from '../../types';
import { AIExportAnalysisModal } from '../modals/AIExportAnalysisModal';
import { BodyProfileModal } from '../modals/BodyProfileModal';
import { MealMemoryModal } from '../modals/MealMemoryModal';

const WEEK_LABELS = ['一', '二', '三', '四', '五', '六', '日'];
const SLOTS: MealSlot[] = ['breakfast', 'lunch', 'dinner', 'snack'];
const FILTER_TABS = ['收藏', '全部', '高蛋白', '中式正餐', '主食', '蔬果轻食', '饮品加餐', '自定义'] as const;
const EDIT_CATEGORIES: FoodCategory[] = ['自定义', '高蛋白', '中式正餐', '主食', '蔬果轻食', '饮品加餐'];

function getWeekDates(todayIso: string, weekOffset = 0) {
  const [y, m, d] = todayIso.split('-').map(Number);
  const now = new Date(y || 2026, (m || 1) - 1, d || 1);
  const dow = (now.getDay() + 6) % 7;
  const monday = new Date(now);
  monday.setDate(now.getDate() - dow + weekOffset * 7);

  return WEEK_LABELS.map((label, idx) => {
    const dt = new Date(monday);
    dt.setDate(monday.getDate() + idx);
    const iso = formatDateISO(dt);
    return { iso, dayNum: dt.getDate(), monthNum: dt.getMonth() + 1, label, isToday: iso === todayIso };
  });
}

export const MealPlannerCard: React.FC = () => {
  const { state, todayIso, aiConfig, updateData } = useApp();
  const profile = state.data.bodyProfile;
  const mealsData = state.data.meals;
  const foodLibrary: FoodLibraryItem[] = useMemo(
    () =>
      Array.isArray(mealsData.foodLibrary) ? mealsData.foodLibrary : createDefaultFoodLibrary(),
    [mealsData.foodLibrary]
  );

  const [weekOffset, setWeekOffset] = useState(0);
  const week = useMemo(() => getWeekDates(todayIso, weekOffset), [todayIso, weekOffset]);
  const [selectedIso, setSelectedIso] = useState(todayIso);
  const [profileOpen, setProfileOpen] = useState(false);
  const [memoryOpen, setMemoryOpen] = useState(false);
  const [aiExportOpen, setAiExportOpen] = useState(false);

  const totalLoggedDays = useMemo(
    () =>
      Object.values(mealsData.dailyLogs || {}).filter((d) => sumDayNutrition(d).count > 0).length,
    [mealsData.dailyLogs]
  );

  const jumpToDate = (iso: string) => {
    setSelectedIso(iso);
    const [ty, tm, td] = todayIso.split('-').map(Number);
    const [sy, sm, sd] = iso.split('-').map(Number);
    const todayDate = new Date(ty, (tm || 1) - 1, td || 1);
    const targetDate = new Date(sy, (sm || 1) - 1, sd || 1);
    const tDow = (todayDate.getDay() + 6) % 7;
    const sDow = (targetDate.getDay() + 6) % 7;
    const tMon = new Date(todayDate);
    tMon.setDate(todayDate.getDate() - tDow);
    const sMon = new Date(targetDate);
    sMon.setDate(targetDate.getDate() - sDow);
    const diffWeeks = Math.round((sMon.getTime() - tMon.getTime()) / (7 * 24 * 60 * 60 * 1000));
    setWeekOffset(diffWeeks);
  };

  // Food Picker & Personal Library Manager Modal State
  const [pickerSlot, setPickerSlot] = useState<MealSlot | null>(null);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<(typeof FILTER_TABS)[number]>('全部');
  const [servings, setServings] = useState(1);

  // Custom / Edit Food form state
  const [editingFoodId, setEditingFoodId] = useState<string | null>(null);
  const [customName, setCustomName] = useState('');
  const [customUnit, setCustomUnit] = useState('1份');
  const [customCategory, setCustomCategory] = useState<FoodCategory>('自定义');
  const [customProtein, setCustomProtein] = useState('20');
  const [customCalories, setCustomCalories] = useState('350');
  const [customCarbs, setCustomCarbs] = useState('30');
  const [customFat, setCustomFat] = useState('10');
  const [saveToFavorites, setSaveToFavorites] = useState(true);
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

  const favCount = useMemo(() => foodLibrary.filter((f) => f.favorite).length, [foodLibrary]);

  const filteredFoods = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...foodLibrary]
      .filter((f) => {
        if (category === '收藏' && !f.favorite) return false;
        if (category !== '全部' && category !== '收藏' && f.category !== category) return false;
        if (!q) return true;
        return (
          f.name.toLowerCase().includes(q) ||
          f.category.includes(q) ||
          f.unit.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => Number(Boolean(b.favorite)) - Number(Boolean(a.favorite)));
  }, [foodLibrary, search, category]);

  const updateFoodLibrary = (updater: (prev: FoodLibraryItem[]) => FoodLibraryItem[]) => {
    updateData('meals', (prev) => {
      const base = Array.isArray(prev.foodLibrary) ? prev.foodLibrary : createDefaultFoodLibrary();
      return { ...prev, foodLibrary: updater(base) };
    });
  };

  const resetCustomForm = () => {
    setEditingFoodId(null);
    setCustomName('');
    setCustomUnit('1份');
    setCustomCategory('自定义');
    setCustomProtein('20');
    setCustomCalories('350');
    setCustomCarbs('30');
    setCustomFat('10');
    setSaveToFavorites(true);
    setEstError('');
  };

  const startEditFood = (item: FoodLibraryItem) => {
    setEditingFoodId(item.id);
    setCustomName(item.name);
    setCustomUnit(item.unit);
    setCustomCategory(item.category);
    setCustomProtein(String(item.protein));
    setCustomCalories(String(item.calories));
    setCustomCarbs(String(item.carbs));
    setCustomFat(String(item.fat));
    setSaveToFavorites(Boolean(item.favorite));
    setEstError('');
  };

  const toggleFavoriteFood = (id: string) => {
    updateFoodLibrary((prev) =>
      prev.map((f) => (f.id === id ? { ...f, favorite: !f.favorite } : f))
    );
  };

  const deleteFoodFromLibrary = (id: string) => {
    updateFoodLibrary((prev) => prev.filter((f) => f.id !== id));
    if (editingFoodId === id) resetCustomForm();
  };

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
    const favorites = foodLibrary.filter((f) => f.favorite);
    const pool = favorites.length > 0 ? favorites : foodLibrary;
    const picked = pool[Math.floor(Math.random() * pool.length)];
    if (picked) addFoodToSlot(slot, createFoodEntry(picked, 1));
  };

  const handleAIEstimate = async () => {
    if (!customName.trim()) return;
    setEstimating(true);
    setEstError('');
    try {
      const est = await estimateFoodNutritionAI(aiConfig, customName.trim());
      setCustomName(est.name);
      setCustomUnit(est.unit || '1份');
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

  const handleSaveCustomOrEdit = (e: React.FormEvent, alsoAddToMeal: boolean) => {
    e.preventDefault();
    const name = customName.trim();
    if (!name) return;

    const payload: Omit<FoodLibraryItem, 'id'> = {
      name,
      category: customCategory,
      unit: customUnit.trim() || '1份',
      protein: Math.max(0, Number(customProtein) || 0),
      calories: Math.max(0, Number(customCalories) || 0),
      carbs: Math.max(0, Number(customCarbs) || 0),
      fat: Math.max(0, Number(customFat) || 0),
      favorite: saveToFavorites,
    };

    if (editingFoodId) {
      updateFoodLibrary((prev) =>
        prev.map((f) => (f.id === editingFoodId ? { ...payload, id: editingFoodId } : f))
      );
      if (alsoAddToMeal && pickerSlot) {
        addFoodToSlot(pickerSlot, createFoodEntry(payload, servings));
        resetCustomForm();
        setPickerSlot(null);
      } else {
        resetCustomForm();
      }
      return;
    }

    // Creating a new custom food
    const newItem: FoodLibraryItem = {
      ...payload,
      id: `food-custom-${Date.now()}`,
    };
    if (saveToFavorites || !alsoAddToMeal) {
      updateFoodLibrary((prev) => [newItem, ...prev]);
    }
    if (alsoAddToMeal && pickerSlot) {
      addFoodToSlot(pickerSlot, createFoodEntry(newItem, servings));
      resetCustomForm();
      setPickerSlot(null);
    } else {
      resetCustomForm();
    }
  };

  const handleAdvice = async () => {
    const waterToday = state.data.hydration?.dailyMl?.[todayIso] || 0;
    if (!aiConfig.apiKey.trim()) {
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

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setMemoryOpen(true)}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[var(--nhp-card)] text-[11px] font-semibold text-[var(--nhp-text)] hover:text-[var(--nhp-accent)] cursor-pointer"
              title="查看长期饮食记忆、蛋白趋势、高频食物排行与体重记录"
            >
              <BookMarked className="w-3 h-3 text-[var(--nhp-accent)]" />
              长期记忆{totalLoggedDays > 0 ? `(${totalLoggedDays}天)` : ''}
            </button>
            <button
              type="button"
              onClick={() => setAiExportOpen(true)}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[var(--nhp-card)] text-[11px] font-semibold text-[var(--nhp-text)] hover:text-[var(--nhp-accent)] cursor-pointer"
              title="一键导出总体数据给 AI 深度分析"
            >
              <Download className="w-3 h-3 text-[var(--nhp-accent)]" />
              AI分析包
            </button>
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

      {/* Week Day Strip with Historical Week Navigation */}
      <div className="space-y-1">
        <div className="flex items-center justify-between text-[10px] text-[var(--nhp-muted)] px-0.5">
          <button
            type="button"
            onClick={() => {
              const nextOff = weekOffset - 1;
              setWeekOffset(nextOff);
              setSelectedIso(getWeekDates(todayIso, nextOff)[0].iso);
            }}
            className="inline-flex items-center gap-0.5 hover:text-[var(--nhp-accent)] cursor-pointer"
          >
            <ChevronLeft className="w-3 h-3" /> 上周
          </button>
          <span className="tabular-nums font-medium">
            {week[0].iso.slice(5)} ~ {week[6].iso.slice(5)}
            {weekOffset !== 0 && (
              <button
                type="button"
                onClick={() => {
                  setWeekOffset(0);
                  setSelectedIso(todayIso);
                }}
                className="ml-1.5 underline text-[var(--nhp-accent)] cursor-pointer"
              >
                回今天
              </button>
            )}
          </span>
          <button
            type="button"
            disabled={weekOffset >= 1}
            onClick={() => {
              const nextOff = weekOffset + 1;
              setWeekOffset(nextOff);
              setSelectedIso(getWeekDates(todayIso, nextOff)[0].iso);
            }}
            className="inline-flex items-center gap-0.5 hover:text-[var(--nhp-accent)] cursor-pointer disabled:opacity-35"
          >
            下周 <ChevronRight className="w-3 h-3" />
          </button>
        </div>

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
                    title="从收藏/食物库随机推荐一道"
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
                      resetCustomForm();
                    }}
                    title={`给${MEAL_SLOT_LABELS[slot]}添加或管理食物`}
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
                    onClick={() => {
                      setPickerSlot(slot);
                      resetCustomForm();
                    }}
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

      {/* Shared Body Profile, Long-Term Diet Memory & AI Analysis Export Modals */}
      <BodyProfileModal open={profileOpen} onClose={() => setProfileOpen(false)} />
      <MealMemoryModal
        open={memoryOpen}
        onClose={() => setMemoryOpen(false)}
        onOpenAIExport={() => setAiExportOpen(true)}
        onJumpToDate={jumpToDate}
      />
      <AIExportAnalysisModal open={aiExportOpen} onClose={() => setAiExportOpen(false)} />

      {/* Personal Editable Food Library + Custom/AI Modal */}
      {pickerSlot &&
        createPortal(
          <div
            className="fixed inset-0 z-[60] flex items-center justify-center bg-black/45 backdrop-blur-sm p-3 sm:p-5"
            onClick={() => setPickerSlot(null)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="nhp-modal w-full max-w-2xl max-h-[90vh] rounded-3xl overflow-hidden flex flex-col"
            >
              <div className="flex items-center justify-between px-5 py-3.5 border-b border-[var(--nhp-border)]">
                <div>
                  <h4 className="text-sm font-bold text-[var(--nhp-text)]">
                    我的食物库 · 添加到 {selectedIso} {MEAL_SLOT_LABELS[pickerSlot]}
                  </h4>
                  <p className="text-[11px] text-[var(--nhp-muted)]">
                    点食物即加入餐单；每项均支持 ★收藏置顶、✏️编辑营养与 🗑️删除（三端同步）
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      if (window.confirm('确定恢复默认食物库吗？（会替换你当前的食物名单）')) {
                        updateFoodLibrary(() => createDefaultFoodLibrary());
                        resetCustomForm();
                      }
                    }}
                    title="恢复默认食物库"
                    className="px-2 py-1 rounded-lg nhp-tile text-[11px] text-[var(--nhp-muted)] hover:text-[var(--nhp-text)] inline-flex items-center gap-1 cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" /> 恢复默认库
                  </button>
                  <button
                    type="button"
                    onClick={() => setPickerSlot(null)}
                    className="w-7 h-7 rounded-full nhp-tile inline-flex items-center justify-center text-[var(--nhp-muted)] cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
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
                      placeholder={`在 ${foodLibrary.length} 种食物中搜索…`}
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

                {/* Category + Favorite Tabs */}
                <div className="flex items-center gap-1 overflow-x-auto nhp-scroll pb-0.5">
                  {FILTER_TABS.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setCategory(cat)}
                      className="px-2.5 py-1 rounded-lg text-[11px] font-medium whitespace-nowrap cursor-pointer inline-flex items-center gap-1"
                      style={
                        category === cat
                          ? { background: 'var(--nhp-accent-soft)', color: 'var(--nhp-accent)' }
                          : { color: 'var(--nhp-muted)' }
                      }
                    >
                      {cat === '收藏' && <Star className="w-3 h-3 fill-current" />}
                      {cat === '收藏' ? `收藏 (${favCount})` : cat}
                    </button>
                  ))}
                </div>

                {/* Editable, Favoritable, Deletable Food Grid */}
                {filteredFoods.length === 0 ? (
                  <div className="nhp-tile rounded-2xl py-6 text-center text-xs text-[var(--nhp-muted)]">
                    当前分类下暂无食物，可在下方新增并收藏你常吃的食物 ✨
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-[220px] overflow-y-auto nhp-scroll pr-1">
                    {filteredFoods.map((f) => {
                      const isEditing = editingFoodId === f.id;
                      return (
                        <div
                          key={f.id}
                          className="nhp-tile rounded-xl px-2.5 py-2 flex items-center justify-between gap-2 transition-all"
                          style={
                            isEditing
                              ? { boxShadow: 'inset 0 0 0 1.5px var(--nhp-accent)' }
                              : undefined
                          }
                        >
                          {/* Click main area to add food to slot */}
                          <button
                            type="button"
                            onClick={() => {
                              addFoodToSlot(pickerSlot, createFoodEntry(f, servings));
                              setPickerSlot(null);
                            }}
                            className="flex-1 min-w-0 text-left cursor-pointer hover:opacity-85"
                            title="点击添加到当前餐"
                          >
                            <div className="font-semibold text-[var(--nhp-text)] truncate flex items-center gap-1">
                              <span>{f.name}</span>
                              <span
                                className="px-1.5 py-0.5 rounded-full text-[10px] font-bold tabular-nums shrink-0"
                                style={{
                                  background: 'var(--nhp-accent-soft)',
                                  color: 'var(--nhp-accent)',
                                }}
                              >
                                {Math.round(f.protein * servings * 10) / 10}g蛋白
                              </span>
                            </div>
                            <div className="text-[10px] text-[var(--nhp-muted)] tabular-nums truncate mt-0.5">
                              {f.unit} · {Math.round(f.calories * servings)}kcal · 碳
                              {Math.round(f.carbs * servings * 10) / 10}g 脂
                              {Math.round(f.fat * servings * 10) / 10}g
                            </div>
                          </button>

                          {/* Star / Edit / Delete Controls */}
                          <div className="flex items-center gap-0.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => toggleFavoriteFood(f.id)}
                              title={f.favorite ? '取消收藏' : '收藏置顶'}
                              className="w-6 h-6 rounded-lg inline-flex items-center justify-center hover:bg-[var(--nhp-card)] cursor-pointer"
                              style={{
                                color: f.favorite ? 'var(--nhp-accent)' : 'var(--nhp-muted)',
                              }}
                            >
                              <Star className={`w-3.5 h-3.5 ${f.favorite ? 'fill-current' : ''}`} />
                            </button>
                            <button
                              type="button"
                              onClick={() => startEditFood(f)}
                              title="编辑此食物营养与名称"
                              className="w-6 h-6 rounded-lg inline-flex items-center justify-center text-[var(--nhp-muted)] hover:text-[var(--nhp-accent)] hover:bg-[var(--nhp-card)] cursor-pointer"
                            >
                              <Pencil className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => deleteFoodFromLibrary(f.id)}
                              title="从食物库删除"
                              className="w-6 h-6 rounded-lg inline-flex items-center justify-center text-[var(--nhp-muted)] hover:text-[var(--nhp-danger)] hover:bg-[var(--nhp-card)] cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Custom / Edit Food + Favorite Form */}
                <form
                  onSubmit={(e) => handleSaveCustomOrEdit(e, !editingFoodId)}
                  className="nhp-tile rounded-2xl p-3 space-y-2.5 border border-[var(--nhp-border)]"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-[var(--nhp-text)]">
                      {editingFoodId ? '✏️ 正在编辑食物库条目' : '➕ 自定义食物（支持收藏复用 & AI 估算）'}
                    </span>
                    <div className="flex items-center gap-1.5">
                      {editingFoodId && (
                        <button
                          type="button"
                          onClick={resetCustomForm}
                          className="px-2 py-1 rounded-lg bg-[var(--nhp-card)] text-[11px] text-[var(--nhp-muted)] cursor-pointer"
                        >
                          取消编辑
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => void handleAIEstimate()}
                        disabled={estimating || !customName.trim()}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                        style={{ background: 'var(--nhp-accent-soft)', color: 'var(--nhp-accent)' }}
                      >
                        {estimating ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : (
                          <Sparkles className="w-3 h-3" />
                        )}
                        AI 估算营养
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-12 gap-2">
                    <input
                      type="text"
                      value={customName}
                      onChange={(e) => setCustomName(e.target.value)}
                      placeholder="食物名称（如：自制鸡胸肉三明治）"
                      className="col-span-12 sm:col-span-6 px-3 py-2 rounded-xl bg-[var(--nhp-card)] border border-[var(--nhp-border)] text-[var(--nhp-text)] outline-none"
                    />
                    <input
                      type="text"
                      value={customUnit}
                      onChange={(e) => setCustomUnit(e.target.value)}
                      placeholder="单位(如 1份/100g)"
                      className="col-span-6 sm:col-span-3 px-2.5 py-2 rounded-xl bg-[var(--nhp-card)] border border-[var(--nhp-border)] text-[var(--nhp-text)] outline-none"
                    />
                    <select
                      value={customCategory}
                      onChange={(e) => setCustomCategory(e.target.value as FoodCategory)}
                      className="col-span-6 sm:col-span-3 px-2 py-2 rounded-xl bg-[var(--nhp-card)] border border-[var(--nhp-border)] text-[var(--nhp-text)] outline-none cursor-pointer"
                    >
                      {EDIT_CATEGORIES.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="grid grid-cols-4 gap-1.5">
                    <label className="space-y-0.5">
                      <span className="text-[10px] text-[var(--nhp-accent)] font-semibold">蛋白质(g)</span>
                      <input
                        type="number"
                        step="0.1"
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
                        step="0.1"
                        value={customCarbs}
                        onChange={(e) => setCustomCarbs(e.target.value)}
                        className="w-full px-2 py-1.5 rounded-lg bg-[var(--nhp-card)] border border-[var(--nhp-border)] text-[var(--nhp-text)] tabular-nums outline-none"
                      />
                    </label>
                    <label className="space-y-0.5">
                      <span className="text-[10px] text-[var(--nhp-muted)]">脂肪(g)</span>
                      <input
                        type="number"
                        step="0.1"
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

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                    <label className="inline-flex items-center gap-1.5 text-[11px] text-[var(--nhp-text)] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={saveToFavorites}
                        onChange={(e) => setSaveToFavorites(e.target.checked)}
                        className="accent-[var(--nhp-accent)]"
                      />
                      <span>
                        {editingFoodId ? '设为 ★收藏置顶' : '保存到我的食物库并 ★收藏置顶'}
                      </span>
                    </label>

                    <div className="flex items-center gap-1.5">
                      {editingFoodId ? (
                        <>
                          <button
                            type="submit"
                            disabled={!customName.trim()}
                            className="px-3.5 py-1.5 rounded-xl font-semibold cursor-pointer disabled:opacity-50"
                            style={{ background: 'var(--nhp-accent)', color: 'var(--nhp-accent-fg)' }}
                          >
                            保存修改
                          </button>
                          <button
                            type="button"
                            disabled={!customName.trim()}
                            onClick={(e) => handleSaveCustomOrEdit(e, true)}
                            className="px-3 py-1.5 rounded-xl bg-[var(--nhp-card)] font-semibold text-[var(--nhp-text)] cursor-pointer disabled:opacity-50"
                          >
                            保存并加入{MEAL_SLOT_LABELS[pickerSlot]}
                          </button>
                        </>
                      ) : (
                        <>
                          <button
                            type="button"
                            disabled={!customName.trim()}
                            onClick={(e) => handleSaveCustomOrEdit(e, false)}
                            className="px-3 py-1.5 rounded-xl bg-[var(--nhp-card)] font-semibold text-[var(--nhp-text)] cursor-pointer disabled:opacity-50"
                          >
                            仅存进食物库
                          </button>
                          <button
                            type="submit"
                            disabled={!customName.trim()}
                            className="px-4 py-1.5 rounded-xl font-semibold cursor-pointer disabled:opacity-50"
                            style={{ background: 'var(--nhp-accent)', color: 'var(--nhp-accent-fg)' }}
                          >
                            保存并加入{MEAL_SLOT_LABELS[pickerSlot]}
                          </button>
                        </>
                      )}
                    </div>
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
