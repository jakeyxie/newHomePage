import type {
  AIConfig,
  BodyProfile,
  DayMeals,
  FoodCategory,
  FoodEntry,
  FoodLibraryItem,
  MealSlot,
} from '../types';

export interface NutritionTargets {
  proteinG: number;
  caloriesKcal: number;
  carbsG: number;
  fatG: number;
  waterMl: number;
  bmr: number;
  proteinPerKg: number;
}

export interface FoodCatalogItem {
  name: string;
  category: FoodCategory;
  unit: string;
  protein: number;
  calories: number;
  carbs: number;
  fat: number;
}

export const EMPTY_DAY_MEALS: DayMeals = {
  breakfast: [],
  lunch: [],
  dinner: [],
  snack: [],
};

export const MEAL_SLOT_LABELS: Record<MealSlot, string> = {
  breakfast: '早餐',
  lunch: '午餐',
  dinner: '晚餐',
  snack: '加餐',
};

/**
 * Mifflin-St Jeor + ISSN sports nutrition evidence-based targets.
 * Prioritizes daily protein & hydration targets from height, weight, age, activity, and goal.
 */
export function calculateNutritionTargets(profile: BodyProfile): NutritionTargets {
  const weight = Math.max(30, Math.min(220, Number(profile.weightKg) || 65));
  const height = Math.max(120, Math.min(230, Number(profile.heightCm) || 172));
  const age = Math.max(12, Math.min(100, Number(profile.age) || 26));

  const bmr = Math.round(
    10 * weight + 6.25 * height - 5 * age + (profile.gender === 'male' ? 5 : -161)
  );

  const actFactor: Record<BodyProfile['activity'], number> = {
    sedentary: 1.25,
    light: 1.4,
    moderate: 1.55,
    active: 1.72,
  };
  const tdee = bmr * actFactor[profile.activity];

  const goalDelta: Record<BodyProfile['goal'], number> = {
    cut: -350,
    maintain: 0,
    bulk: 280,
  };
  const caloriesKcal = Math.max(1200, Math.round((tdee + goalDelta[profile.goal]) / 10) * 10);

  // Protein g/kg: prioritized cleanly by goal + training level
  let proteinPerKg = 1.2;
  if (profile.goal === 'bulk') {
    proteinPerKg = profile.activity === 'active' || profile.activity === 'moderate' ? 1.8 : 1.6;
  } else if (profile.goal === 'cut') {
    proteinPerKg = profile.activity === 'active' || profile.activity === 'moderate' ? 1.7 : 1.5;
  } else {
    proteinPerKg = profile.activity === 'active' ? 1.5 : profile.activity === 'moderate' ? 1.35 : 1.2;
  }

  const calculatedProtein = Math.round(weight * proteinPerKg);
  const proteinG =
    profile.customProteinG && profile.customProteinG >= 20
      ? Math.round(profile.customProteinG)
      : calculatedProtein;

  const fatG = Math.round((caloriesKcal * 0.25) / 9);
  const carbsG = Math.max(50, Math.round((caloriesKcal - proteinG * 4 - fatG * 9) / 4));

  const waterBasePerKg: Record<BodyProfile['activity'], number> = {
    sedentary: 33,
    light: 35,
    moderate: 38,
    active: 42,
  };
  const calculatedWater = Math.round((weight * waterBasePerKg[profile.activity]) / 50) * 50;
  const waterMl =
    profile.customWaterMl && profile.customWaterMl >= 800
      ? Math.round(profile.customWaterMl)
      : Math.max(1500, Math.min(4500, calculatedWater));

  return {
    proteinG,
    caloriesKcal,
    carbsG,
    fatG,
    waterMl,
    bmr,
    proteinPerKg,
  };
}

export function sumDayNutrition(day?: DayMeals) {
  const safe = day || EMPTY_DAY_MEALS;
  const all = [...safe.breakfast, ...safe.lunch, ...safe.dinner, ...safe.snack];
  let protein = 0;
  let calories = 0;
  let carbs = 0;
  let fat = 0;
  for (const item of all) {
    const s = item.servings || 1;
    protein += item.protein * s;
    calories += item.calories * s;
    carbs += item.carbs * s;
    fat += item.fat * s;
  }
  return {
    protein: Math.round(protein * 10) / 10,
    calories: Math.round(calories),
    carbs: Math.round(carbs * 10) / 10,
    fat: Math.round(fat * 10) / 10,
    count: all.length,
  };
}

export const FOOD_CATALOG: FoodCatalogItem[] = [
  // 高蛋白
  { name: '水煮鸡蛋', category: '高蛋白', unit: '1个(55g)', protein: 6.5, calories: 78, carbs: 0.6, fat: 5.3 },
  { name: '鸡蛋白', category: '高蛋白', unit: '2个', protein: 7.2, calories: 34, carbs: 0.5, fat: 0.1 },
  { name: '煎/香煎鸡胸肉', category: '高蛋白', unit: '100g', protein: 24, calories: 135, carbs: 0, fat: 3.5 },
  { name: '卤牛肉/瘦牛肉', category: '高蛋白', unit: '100g', protein: 22, calories: 165, carbs: 1, fat: 8 },
  { name: '清蒸鲈鱼', category: '高蛋白', unit: '150g', protein: 27, calories: 165, carbs: 0.5, fat: 5.5 },
  { name: '去壳鲜虾仁', category: '高蛋白', unit: '100g', protein: 20, calories: 95, carbs: 0.5, fat: 1.2 },
  { name: '三文鱼刺/煎三文鱼', category: '高蛋白', unit: '100g', protein: 20, calories: 205, carbs: 0, fat: 13 },
  { name: '去皮鸡腿肉', category: '高蛋白', unit: '100g', protein: 19, calories: 155, carbs: 0, fat: 8 },
  { name: '瘦猪里脊', category: '高蛋白', unit: '100g', protein: 21, calories: 145, carbs: 0, fat: 6 },
  { name: '乳清蛋白粉', category: '高蛋白', unit: '1勺(30g)', protein: 24, calories: 120, carbs: 3, fat: 1.5 },
  { name: '纯牛奶', category: '高蛋白', unit: '250ml', protein: 8.2, calories: 155, carbs: 12, fat: 8.5 },
  { name: '脱脂/低脂牛奶', category: '高蛋白', unit: '250ml', protein: 8.5, calories: 95, carbs: 12, fat: 1.5 },
  { name: '无糖希腊酸奶', category: '高蛋白', unit: '150g', protein: 13, calories: 110, carbs: 6, fat: 3.5 },
  { name: '嫩豆腐/北豆腐', category: '高蛋白', unit: '150g', protein: 12, calories: 125, carbs: 3, fat: 6.5 },
  { name: '无糖豆浆', category: '高蛋白', unit: '300ml', protein: 9, calories: 95, carbs: 5, fat: 4.5 },
  { name: '毛豆仁', category: '高蛋白', unit: '100g', protein: 11, calories: 122, carbs: 9, fat: 5 },
  { name: '金枪鱼罐头(水浸)', category: '高蛋白', unit: '100g', protein: 24, calories: 108, carbs: 0, fat: 1 },

  // 主食
  { name: '白米饭', category: '主食', unit: '1碗(150g)', protein: 4, calories: 175, carbs: 39, fat: 0.4 },
  { name: '糙米/杂粮饭', category: '主食', unit: '1碗(150g)', protein: 4.5, calories: 170, carbs: 35, fat: 1.4 },
  { name: '即食燕麦片', category: '主食', unit: '50g', protein: 6.8, calories: 190, carbs: 32, fat: 3.5 },
  { name: '全麦吐司', category: '主食', unit: '2片(70g)', protein: 7.5, calories: 175, carbs: 30, fat: 2.5 },
  { name: '荞麦面(煮熟)', category: '主食', unit: '1碗(200g)', protein: 9, calories: 215, carbs: 42, fat: 1.2 },
  { name: '蒸红薯/紫薯', category: '主食', unit: '150g', protein: 2.2, calories: 145, carbs: 33, fat: 0.3 },
  { name: '甜玉米', category: '主食', unit: '1根(200g)', protein: 5.5, calories: 175, carbs: 36, fat: 2 },
  { name: '鲜肉大包', category: '主食', unit: '1个(100g)', protein: 8.5, calories: 230, carbs: 31, fat: 8 },
  { name: '牛肉水饺', category: '主食', unit: '10个', protein: 16, calories: 360, carbs: 44, fat: 12 },

  // 中式正餐
  { name: '番茄炒蛋盖饭', category: '中式正餐', unit: '1份', protein: 16, calories: 520, carbs: 68, fat: 18 },
  { name: '照烧鸡腿饭', category: '中式正餐', unit: '1份', protein: 30, calories: 610, carbs: 70, fat: 21 },
  { name: '滑蛋牛肉盖饭', category: '中式正餐', unit: '1份', protein: 32, calories: 620, carbs: 66, fat: 22 },
  { name: '黄焖鸡米饭', category: '中式正餐', unit: '1份', protein: 31, calories: 650, carbs: 72, fat: 24 },
  { name: '兰州牛肉拉面', category: '中式正餐', unit: '1碗', protein: 20, calories: 540, carbs: 84, fat: 12 },
  { name: '菌菇豆腐荞麦汤面', category: '中式正餐', unit: '1碗', protein: 18, calories: 380, carbs: 52, fat: 9 },
  { name: '黑椒牛柳意面', category: '中式正餐', unit: '1份', protein: 26, calories: 560, carbs: 64, fat: 19 },
  { name: '鸡胸牛油果轻食碗', category: '中式正餐', unit: '1份', protein: 34, calories: 440, carbs: 34, fat: 17 },
  { name: '三文鱼波奇饭', category: '中式正餐', unit: '1份', protein: 29, calories: 520, carbs: 56, fat: 18 },
  { name: '番茄牛腩煲', category: '中式正餐', unit: '1份(250g)', protein: 26, calories: 350, carbs: 14, fat: 20 },
  { name: '麻辣烫(高蛋白配菜)', category: '中式正餐', unit: '1碗', protein: 28, calories: 480, carbs: 45, fat: 18 },
  { name: '沙县鸡腿套餐', category: '中式正餐', unit: '1份', protein: 29, calories: 640, carbs: 74, fat: 22 },

  // 蔬果轻食
  { name: '白灼西兰花', category: '蔬果轻食', unit: '150g', protein: 4.2, calories: 52, carbs: 9, fat: 0.5 },
  { name: '清炒时蔬(青菜)', category: '蔬果轻食', unit: '200g', protein: 3, calories: 95, carbs: 7, fat: 6 },
  { name: '凉拌黄瓜木耳', category: '蔬果轻食', unit: '150g', protein: 2, calories: 55, carbs: 7, fat: 2 },
  { name: '香蕉', category: '蔬果轻食', unit: '1根(120g)', protein: 1.3, calories: 105, carbs: 27, fat: 0.3 },
  { name: '苹果', category: '蔬果轻食', unit: '1个(180g)', protein: 0.5, calories: 95, carbs: 25, fat: 0.3 },
  { name: '牛油果', category: '蔬果轻食', unit: '半个(75g)', protein: 1.5, calories: 120, carbs: 6, fat: 11 },
  { name: '蓝莓', category: '蔬果轻食', unit: '100g', protein: 0.7, calories: 57, carbs: 14, fat: 0.3 },

  // 饮品加餐
  { name: '冰美式咖啡', category: '饮品加餐', unit: '1杯', protein: 0.3, calories: 10, carbs: 1, fat: 0 },
  { name: '拿铁咖啡(无糖)', category: '饮品加餐', unit: '1杯(350ml)', protein: 8, calories: 145, carbs: 12, fat: 7 },
  { name: '每日坚果', category: '饮品加餐', unit: '1小包(25g)', protein: 4.5, calories: 145, carbs: 6, fat: 12 },
  { name: '即食鸡肉肠/蛋白棒', category: '饮品加餐', unit: '1根', protein: 15, calories: 165, carbs: 14, fat: 5 },
  { name: '黑巧克力(70%+)', category: '饮品加餐', unit: '20g', protein: 1.6, calories: 115, carbs: 8, fat: 8.5 },
  { name: '卤蛋', category: '饮品加餐', unit: '1个', protein: 7, calories: 85, carbs: 1.5, fat: 5.5 },
];

export function createDefaultFoodLibrary(): FoodLibraryItem[] {
  return FOOD_CATALOG.map((item, idx) => ({
    ...item,
    id: `food-def-${idx + 1}`,
    favorite: idx < 4, // default favorite top staples (egg, egg white, chicken breast, beef)
  }));
}

export function createFoodEntry(
  item: Pick<FoodLibraryItem, 'name' | 'unit' | 'protein' | 'calories' | 'carbs' | 'fat'>,
  servings = 1
): FoodEntry {
  return {
    id: `fd-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: item.name,
    unit: item.unit,
    servings,
    protein: item.protein,
    calories: item.calories,
    carbs: item.carbs,
    fat: item.fat,
  };
}

export async function estimateFoodNutritionAI(
  aiConfig: AIConfig,
  foodQuery: string
): Promise<FoodCatalogItem> {
  const baseUrl = aiConfig.baseUrl.trim().replace(/\/+$/, '');
  const apiKey = aiConfig.apiKey.trim();
  const model = aiConfig.model.trim() || 'deepseek-chat';
  if (!baseUrl || !apiKey) {
    throw new Error('请先在「+ 卡片 → AI 卡片工坊」中填入你的 API Key');
  }
  const endpoint = baseUrl.endsWith('/chat/completions') ? baseUrl : `${baseUrl}/chat/completions`;
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({
      model,
      temperature: 0.2,
      messages: [
        {
          role: 'system',
          content:
            '你是精准的中国营养师。根据用户描述的食物，只输出纯 JSON（无 markdown）：{"name":"简短菜名","unit":"份量如1份","protein":数值,"calories":数值,"carbs":数值,"fat":数值}',
        },
        { role: 'user', content: `请估算营养含量：${foodQuery}` },
      ],
    }),
  });
  if (!res.ok) throw new Error(`AI 估算失败 (${res.status})`);
  const json = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
  const raw = (json.choices?.[0]?.message?.content || '')
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  const parsed = JSON.parse(raw) as Partial<FoodCatalogItem>;
  return {
    name: parsed.name || foodQuery.slice(0, 18),
    category: '中式正餐',
    unit: parsed.unit || '1份',
    protein: Math.max(0, Number(parsed.protein) || 0),
    calories: Math.max(0, Number(parsed.calories) || 0),
    carbs: Math.max(0, Number(parsed.carbs) || 0),
    fat: Math.max(0, Number(parsed.fat) || 0),
  };
}

export async function getAINutritionAdvice(
  aiConfig: AIConfig,
  profile: BodyProfile,
  targets: NutritionTargets,
  consumed: { protein: number; calories: number; carbs: number; fat: number },
  waterMlToday: number
): Promise<string> {
  const baseUrl = aiConfig.baseUrl.trim().replace(/\/+$/, '');
  const apiKey = aiConfig.apiKey.trim();
  const model = aiConfig.model.trim() || 'deepseek-chat';
  if (!baseUrl || !apiKey) {
    throw new Error('请先在「+ 卡片 → AI 卡片工坊」配置你的 API Key');
  }
  const endpoint = baseUrl.endsWith('/chat/completions') ? baseUrl : `${baseUrl}/chat/completions`;
  const goalMap = { cut: '减脂', maintain: '维持体重', bulk: '增肌' };
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({
      model,
      temperature: 0.5,
      messages: [
        {
          role: 'system',
          content:
            '你是简练务实的个人营养教练。用 2 句中文（80字内）直接给出补蛋白质和饮水建议，不要寒暄和多余格式。',
        },
        {
          role: 'user',
          content: `体征：${profile.gender === 'male' ? '男' : '女'} ${profile.age}岁 ${profile.heightCm}cm ${profile.weightKg}kg，目标${goalMap[profile.goal]}。今日目标：蛋白${targets.proteinG}g/热量${targets.caloriesKcal}kcal/饮水${targets.waterMl}ml。当前已摄入：蛋白${consumed.protein}g/热量${consumed.calories}kcal/饮水${waterMlToday}ml。请给具体下一餐建议。`,
        },
      ],
    }),
  });
  if (!res.ok) throw new Error(`AI 点评失败 (${res.status})`);
  const json = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
  return (json.choices?.[0]?.message?.content || '').trim() || '建议下一餐优先补充优质蛋白与适量饮水。';
}
