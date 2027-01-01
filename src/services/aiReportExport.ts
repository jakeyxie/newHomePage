import { formatDateISO } from '../data/defaults';
import type { AIConfig, DayMeals, MealSlot, PersistedAppState } from '../types';
import { calculateNutritionTargets, MEAL_SLOT_LABELS, sumDayNutrition } from './nutritionService';

export type ExportRangeKey = '7d' | '30d' | '90d' | 'all';

export interface AIExportOptions {
  range: ExportRangeKey;
  includeDiet: boolean;
  includeHydration: boolean;
  includeFocus: boolean;
  includeHabits: boolean;
  includeTodos: boolean;
  includeSubscriptions: boolean;
  redactPrivateTitles: boolean;
}

export interface DietPeriodSummary {
  daysLogged: number;
  proteinGoalDays: number;
  proteinHitRate: number;
  avgProtein: number;
  avgCalories: number;
  avgCarbs: number;
  avgFat: number;
  topFoods: Array<{ name: string; count: number; totalProtein: number; avgCalories: number }>;
  dailyRecords: Array<{
    date: string;
    protein: number;
    calories: number;
    carbs: number;
    fat: number;
    itemCount: number;
    meals: DayMeals;
  }>;
}

function getCutoffDate(range: ExportRangeKey, todayIso: string): string | null {
  if (range === 'all') return null;
  const days = range === '7d' ? 7 : range === '30d' ? 30 : 90;
  const [y, m, d] = todayIso.split('-').map(Number);
  const dt = new Date(y || 2026, (m || 1) - 1, d || 1);
  dt.setDate(dt.getDate() - (days - 1));
  return formatDateISO(dt);
}

export function rangeLabelText(range: ExportRangeKey): string {
  switch (range) {
    case '7d':
      return '近 7 天';
    case '30d':
      return '近 30 天';
    case '90d':
      return '近 90 天';
    case 'all':
      return '全部历史';
  }
}

export function summarizeDietHistory(
  state: PersistedAppState,
  range: ExportRangeKey,
  todayIso: string
): DietPeriodSummary {
  const cutoff = getCutoffDate(range, todayIso);
  const targets = calculateNutritionTargets(state.data.bodyProfile);
  const logs = state.data.meals?.dailyLogs || {};

  const dailyRecords: DietPeriodSummary['dailyRecords'] = [];
  const foodCounter = new Map<
    string,
    { name: string; count: number; totalProtein: number; totalCalories: number }
  >();

  for (const [date, meals] of Object.entries(logs)) {
    if (cutoff && date < cutoff) continue;
    const sum = sumDayNutrition(meals);
    if (sum.count === 0) continue;
    dailyRecords.push({
      date,
      protein: sum.protein,
      calories: sum.calories,
      carbs: sum.carbs,
      fat: sum.fat,
      itemCount: sum.count,
      meals,
    });

    const slots: MealSlot[] = ['breakfast', 'lunch', 'dinner', 'snack'];
    for (const sl of slots) {
      for (const f of meals[sl] || []) {
        const key = f.name.trim();
        if (!key) continue;
        const sv = f.servings || 1;
        const prev = foodCounter.get(key) || {
          name: key,
          count: 0,
          totalProtein: 0,
          totalCalories: 0,
        };
        prev.count += 1;
        prev.totalProtein += f.protein * sv;
        prev.totalCalories += f.calories * sv;
        foodCounter.set(key, prev);
      }
    }
  }

  dailyRecords.sort((a, b) => b.date.localeCompare(a.date));

  const daysLogged = dailyRecords.length;
  const proteinGoalDays = dailyRecords.filter((r) => r.protein >= targets.proteinG * 0.95).length;
  const sumP = dailyRecords.reduce((a, r) => a + r.protein, 0);
  const sumCal = dailyRecords.reduce((a, r) => a + r.calories, 0);
  const sumCarb = dailyRecords.reduce((a, r) => a + r.carbs, 0);
  const sumFat = dailyRecords.reduce((a, r) => a + r.fat, 0);

  const topFoods = Array.from(foodCounter.values())
    .sort((a, b) => b.count - a.count || b.totalProtein - a.totalProtein)
    .slice(0, 10)
    .map((f) => ({
      name: f.name,
      count: f.count,
      totalProtein: Math.round(f.totalProtein * 10) / 10,
      avgCalories: Math.round(f.totalCalories / Math.max(1, f.count)),
    }));

  return {
    daysLogged,
    proteinGoalDays,
    proteinHitRate: daysLogged > 0 ? Math.round((proteinGoalDays / daysLogged) * 100) : 0,
    avgProtein: daysLogged > 0 ? Math.round((sumP / daysLogged) * 10) / 10 : 0,
    avgCalories: daysLogged > 0 ? Math.round(sumCal / daysLogged) : 0,
    avgCarbs: daysLogged > 0 ? Math.round((sumCarb / daysLogged) * 10) / 10 : 0,
    avgFat: daysLogged > 0 ? Math.round((sumFat / daysLogged) * 10) / 10 : 0,
    topFoods,
    dailyRecords,
  };
}

export function buildStructuredExportJson(
  state: PersistedAppState,
  opts: AIExportOptions,
  todayIso: string
): Record<string, unknown> {
  const cutoff = getCutoffDate(opts.range, todayIso);
  const profile = state.data.bodyProfile;
  const targets = calculateNutritionTargets(profile);
  const bmi = Math.round((profile.weightKg / Math.pow(profile.heightCm / 100, 2)) * 10) / 10;

  const out: Record<string, unknown> = {
    schema: 'newhomepage-ai-analysis/v1',
    exportedAt: new Date().toISOString(),
    range: rangeLabelText(opts.range),
    profile: {
      ...profile,
      bmi,
      recommendedTargets: targets,
      dietMemoryNote: state.data.meals?.dietMemoryNote || '',
      weightLog: state.data.meals?.weightLog || [],
    },
  };

  if (opts.includeDiet) {
    const diet = summarizeDietHistory(state, opts.range, todayIso);
    out.diet = {
      summary: {
        daysLogged: diet.daysLogged,
        proteinGoalDays: diet.proteinGoalDays,
        proteinHitRatePct: diet.proteinHitRate,
        avgProteinG: diet.avgProtein,
        avgCaloriesKcal: diet.avgCalories,
        avgCarbsG: diet.avgCarbs,
        avgFatG: diet.avgFat,
      },
      topFoods: diet.topFoods,
      favoriteFoods: (state.data.meals?.foodLibrary || [])
        .filter((f) => f.favorite)
        .map((f) => ({ name: f.name, unit: f.unit, protein: f.protein, calories: f.calories })),
      dailyLogs: diet.dailyRecords.map((r) => ({
        date: r.date,
        totals: { protein: r.protein, calories: r.calories, carbs: r.carbs, fat: r.fat },
        meals: {
          breakfast: r.meals.breakfast.map((f) => `${f.name}×${f.servings}(${f.protein}g蛋白/${f.calories}kcal)`),
          lunch: r.meals.lunch.map((f) => `${f.name}×${f.servings}(${f.protein}g蛋白/${f.calories}kcal)`),
          dinner: r.meals.dinner.map((f) => `${f.name}×${f.servings}(${f.protein}g蛋白/${f.calories}kcal)`),
          snack: r.meals.snack.map((f) => `${f.name}×${f.servings}(${f.protein}g蛋白/${f.calories}kcal)`),
        },
      })),
    };
  }

  if (opts.includeHydration) {
    const entries = Object.entries(state.data.hydration?.dailyMl || {})
      .filter(([date, ml]) => (!cutoff || date >= cutoff) && ml > 0)
      .sort(([a], [b]) => b.localeCompare(a));
    const avgMl =
      entries.length > 0
        ? Math.round(entries.reduce((s, [, ml]) => s + ml, 0) / entries.length)
        : 0;
    const hitDays = entries.filter(([, ml]) => ml >= targets.waterMl).length;
    out.hydration = {
      goalMl: targets.waterMl,
      daysLogged: entries.length,
      avgMl,
      hitRatePct: entries.length > 0 ? Math.round((hitDays / entries.length) * 100) : 0,
      dailyMl: Object.fromEntries(entries),
    };
  }

  if (opts.includeFocus) {
    const daily = Object.entries(state.data.focusLog?.dailyMinutes || {})
      .filter(([date, m]) => (!cutoff || date >= cutoff) && m > 0)
      .sort(([a], [b]) => b.localeCompare(a));
    const totalMinutes = daily.reduce((s, [, m]) => s + m, 0);
    out.focus = {
      activeDays: daily.length,
      totalMinutes,
      totalHours: Math.round((totalMinutes / 60) * 10) / 10,
      avgMinutesPerActiveDay: daily.length > 0 ? Math.round(totalMinutes / daily.length) : 0,
      dailyMinutes: Object.fromEntries(daily),
    };
  }

  if (opts.includeHabits) {
    out.habits = (state.data.habits || []).map((h) => {
      const checkedDates = Object.entries(h.checks || {})
        .filter(([date, v]) => v && (!cutoff || date >= cutoff))
        .map(([date]) => date)
        .sort();
      return {
        name: h.name,
        target: h.target,
        checkedDaysCount: checkedDates.length,
        recentCheckedDates: checkedDates.slice(-14),
      };
    });
  }

  if (opts.includeTodos) {
    const agenda = state.data.agenda || [];
    const doneCount = agenda.filter((a) => a.done).length;
    out.todos = {
      total: agenda.length,
      done: doneCount,
      pending: agenda.length - doneCount,
      completionRatePct: agenda.length > 0 ? Math.round((doneCount / agenda.length) * 100) : 0,
      items: opts.redactPrivateTitles
        ? undefined
        : agenda.slice(0, 30).map((a) => ({
            text: a.text,
            period: a.period,
            done: a.done,
            dueDate: a.dueDate,
          })),
    };
  }

  if (opts.includeSubscriptions) {
    const subs = (state.data.subscriptions || []).filter((s) => !s.paused);
    const monthlyTotal =
      Math.round(subs.reduce((sum, s) => sum + (s.priceMonthly || 0), 0) * 10) / 10;
    out.subscriptions = {
      activeCount: subs.length,
      monthlyTotalCNY: monthlyTotal,
      yearlyTotalCNY: Math.round(monthlyTotal * 12),
      items: opts.redactPrivateTitles
        ? undefined
        : subs.map((s) => ({
            name: s.name,
            category: s.category,
            monthlyCost: s.priceMonthly,
            cycle: s.billingCycle || 'monthly',
          })),
    };
  }

  return out;
}

export function buildAIAnalysisMarkdown(
  state: PersistedAppState,
  opts: AIExportOptions,
  todayIso: string
): string {
  const profile = state.data.bodyProfile;
  const targets = calculateNutritionTargets(profile);
  const bmi = Math.round((profile.weightKg / Math.pow(profile.heightCm / 100, 2)) * 10) / 10;
  const goalMap = { cut: '减脂', maintain: '维持体态', bulk: '增肌' };
  const actMap = {
    sedentary: '久坐',
    light: '轻度活动',
    moderate: '中等运动',
    active: '高强度训练',
  };

  const lines: string[] = [
    `# 我的 newHomePage 综合个人健康与效率数据报告（${rangeLabelText(opts.range)}）`,
    '',
    '> **请扮演我的私人营养师 + 效率与生活教练**，根据下方真实长期记录数据进行深度分析，输出：',
    '> 1. **饮食与营养结构诊断**（重点看蛋白质是否长期达标、热量与碳水/脂肪失衡点、哪些高频食物需要微调）；',
    '> 2. **结合我长期偏好与体征的「下周可执行饮食优化方案」**（给出具体到早餐/午餐/晚餐/加餐的替换建议）；',
    '> 3. **饮水、专注时长、习惯与待办节奏联动复盘**（找出精力高/低谷规律与可执行改进点）；',
    '> 4. **3 条下周最容易落地、收益最高的小行动**。',
    '',
    '---',
    '',
    '## 一、个人体征档案与推荐目标',
    `- 基本信息：${profile.gender === 'male' ? '男' : '女'}，${profile.age} 岁，身高 ${profile.heightCm} cm，当前体重 ${profile.weightKg} kg（BMI ${bmi}）`,
    `- 活动与目标：${actMap[profile.activity]} / ${goalMap[profile.goal]}`,
    `- 每日推荐目标：**蛋白质 ${targets.proteinG}g** · 热量 ${targets.caloriesKcal} kcal · 碳水 ${targets.carbsG}g · 脂肪 ${targets.fatG}g · **饮水 ${targets.waterMl} ml**`,
  ];

  if (state.data.meals?.dietMemoryNote?.trim()) {
    lines.push(`- **长期饮食记忆/偏好/忌口**：${state.data.meals.dietMemoryNote.trim()}`);
  }
  const weights = state.data.meals?.weightLog || [];
  if (weights.length > 0) {
    lines.push(
      `- 体重变化记录：${weights
        .slice(-10)
        .map((w) => `${w.date}: ${w.weightKg}kg`)
        .join(' → ')}`
    );
  }

  if (opts.includeDiet) {
    const diet = summarizeDietHistory(state, opts.range, todayIso);
    lines.push('', '## 二、长期饮食记忆与营养统计');
    lines.push(
      `- 统计区间内有记录天数：**${diet.daysLogged} 天**；蛋白质达标（≥95% 目标）：**${diet.proteinGoalDays} 天（${diet.proteinHitRate}%）**`
    );
    lines.push(
      `- 日均摄入：**蛋白质 ${diet.avgProtein}g**（目标 ${targets.proteinG}g） · 热量 ${diet.avgCalories} kcal · 碳水 ${diet.avgCarbs}g · 脂肪 ${diet.avgFat}g`
    );
    if (diet.topFoods.length > 0) {
      lines.push(
        `- 高频常吃食物 Top ${diet.topFoods.length}：${diet.topFoods
          .map((f) => `${f.name}(${f.count}次, 累计蛋白${f.totalProtein}g)`)
          .join('、')}`
      );
    }
    const favs = (state.data.meals?.foodLibrary || []).filter((f) => f.favorite);
    if (favs.length > 0) {
      lines.push(
        `- 个人收藏常备食物库：${favs
          .slice(0, 15)
          .map((f) => `${f.name}(${f.protein}g蛋白/${f.calories}kcal)`)
          .join('、')}`
      );
    }
    if (diet.dailyRecords.length > 0) {
      lines.push('', '### 每日饮食明细（最近最多 30 天）');
      for (const r of diet.dailyRecords.slice(0, 30)) {
        const mealParts = (['breakfast', 'lunch', 'dinner', 'snack'] as MealSlot[])
          .map((sl) => {
            const list = r.meals[sl] || [];
            if (!list.length) return '';
            return `${MEAL_SLOT_LABELS[sl]}: ${list
              .map((f) => `${f.name}${f.servings !== 1 ? `×${f.servings}` : ''}`)
              .join('+')}`;
          })
          .filter(Boolean)
          .join(' | ');
        lines.push(
          `- **${r.date}**：蛋白 ${r.protein}g / 热量 ${r.calories}kcal / 碳${r.carbs}g 脂${r.fat}g — ${mealParts}`
        );
      }
    }
  }

  if (opts.includeHydration) {
    const cutoff = getCutoffDate(opts.range, todayIso);
    const entries = Object.entries(state.data.hydration?.dailyMl || {})
      .filter(([date, ml]) => (!cutoff || date >= cutoff) && ml > 0)
      .sort(([a], [b]) => b.localeCompare(a));
    const avgMl =
      entries.length > 0
        ? Math.round(entries.reduce((s, [, ml]) => s + ml, 0) / entries.length)
        : 0;
    const hit = entries.filter(([, ml]) => ml >= targets.waterMl).length;
    lines.push('', '## 三、饮水习惯记录');
    lines.push(
      `- 有效记录 ${entries.length} 天，日均饮水 **${avgMl} ml**（目标 ${targets.waterMl} ml），达标 ${hit} 天`
    );
    if (entries.length > 0) {
      lines.push(
        `- 最近明细：${entries
          .slice(0, 14)
          .map(([d, ml]) => `${d}:${ml}ml`)
          .join('，')}`
      );
    }
  }

  if (opts.includeFocus) {
    const cutoff = getCutoffDate(opts.range, todayIso);
    const daily = Object.entries(state.data.focusLog?.dailyMinutes || {})
      .filter(([date, m]) => (!cutoff || date >= cutoff) && m > 0)
      .sort(([a], [b]) => b.localeCompare(a));
    const totalMins = daily.reduce((s, [, m]) => s + m, 0);
    lines.push('', '## 四、深度专注统计');
    lines.push(
      `- 活跃专注 ${daily.length} 天，累计 **${totalMins} 分钟（${(totalMins / 60).toFixed(1)} 小时）**`
    );
    if (daily.length > 0) {
      lines.push(
        `- 最近专注日：${daily
          .slice(0, 14)
          .map(([d, m]) => `${d}:${m}分钟`)
          .join('，')}`
      );
    }
  }

  if (opts.includeHabits && (state.data.habits || []).length > 0) {
    const cutoff = getCutoffDate(opts.range, todayIso);
    lines.push('', '## 五、习惯打卡情况');
    for (const h of state.data.habits) {
      const cnt = Object.entries(h.checks || {}).filter(
        ([d, v]) => v && (!cutoff || d >= cutoff)
      ).length;
      lines.push(`- ${h.name}（目标 ${h.target}）：区间内已打卡 ${cnt} 天`);
    }
  }

  if (opts.includeTodos) {
    const agenda = state.data.agenda || [];
    const done = agenda.filter((a) => a.done).length;
    lines.push('', '## 六、待办执行概况');
    lines.push(`- 总待办 ${agenda.length} 项：已完成 ${done} 项，待推进 ${agenda.length - done} 项`);
    if (!opts.redactPrivateTitles && agenda.length > 0) {
      const pending = agenda.filter((a) => !a.done).slice(0, 10);
      if (pending.length > 0) {
        lines.push(`- 当前未完成重点：${pending.map((a) => a.text.replace(/\s+/g, ' ').slice(0, 40)).join('；')}`);
      }
    }
  }

  if (opts.includeSubscriptions && (state.data.subscriptions || []).length > 0) {
    const subs = state.data.subscriptions.filter((s) => !s.paused);
    const mTotal = Math.round(subs.reduce((s, x) => s + (x.priceMonthly || 0), 0) * 10) / 10;
    lines.push('', '## 七、固定订阅支出');
    lines.push(`- 活跃订阅 ${subs.length} 项，折合月均 ¥${mTotal}（年均 ¥${Math.round(mTotal * 12)}）`);
    if (!opts.redactPrivateTitles) {
      lines.push(
        `- 明细：${subs.map((s) => `${s.name}(¥${s.priceMonthly}/月)`).join('、')}`
      );
    }
  }

  return lines.join('\n');
}

export async function runInAppAIAnalysis(
  aiConfig: AIConfig,
  markdownPrompt: string
): Promise<string> {
  if (!aiConfig.apiKey.trim()) {
    throw new Error('请先在「+ 卡片 → AI 卡片工坊」中填入 API Key，或直接点击上方「复制 Prompt」粘到 ChatGPT / Claude / DeepSeek 分析！');
  }
  const base = (aiConfig.baseUrl || 'https://api.deepseek.com/v1').replace(/\/+$/, '');
  const res = await fetch(`${base}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${aiConfig.apiKey.trim()}`,
    },
    body: JSON.stringify({
      model: aiConfig.model || 'deepseek-chat',
      temperature: 0.45,
      messages: [
        {
          role: 'system',
          content:
            '你是资深注册营养师与个人效率教练。请基于用户的真实长期数据输出结构清晰、具体可执行、语气鼓励的中文深度分析报告（使用简洁 Markdown 标题和要点）。',
        },
        { role: 'user', content: markdownPrompt },
      ],
    }),
  });
  if (!res.ok) {
    const txt = await res.text().catch(() => '');
    throw new Error(`AI 接口请求失败 (${res.status})${txt ? `: ${txt.slice(0, 120)}` : ''}`);
  }
  const json = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const content = json.choices?.[0]?.message?.content?.trim();
  if (!content) throw new Error('AI 未返回有效分析内容');
  return content;
}
