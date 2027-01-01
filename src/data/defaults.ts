import type { PersistedAppState } from '../types';
import { createDefaultFoodLibrary } from '../services/nutritionService';

export function formatDateISO(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function offsetDateISO(offsetDays: number): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return formatDateISO(d);
}

export function createDefaultState(): PersistedAppState {
  const today = formatDateISO();

  return {
    version: 3,
    // Always 0 for unedited default state so a brand-new device NEVER overwrites real cloud data on login!
    updatedAt: 0,
    activeBoardId: 'board-work',
    searchEngineId: 'google',
    theme: {
      mode: 'cream',
      accent: '#E06D1C',
      wallpaperId: 'warm-cream',
      customWallpaperUrl: '',
      glassBlur: 18,
      glassOpacity: 0.42,
      ambientEffect: 'none',
    },
    boards: [
      {
        id: 'board-work',
        name: '工作台',
        icon: 'briefcase',
        cards: [
          { id: 'c-agenda', type: 'daily-agenda', size: 'wide' },
          { id: 'c-sound', type: 'sound-pomodoro', size: 'wide' },
          { id: 'c-focus-heatmap', type: 'focus-heatmap', size: 'large' },
          { id: 'c-followups', type: 'follow-ups', size: 'sm' },
          { id: 'c-shortcuts', type: 'shortcuts', size: 'wide' },
          { id: 'c-snippets', type: 'snippets', size: 'sm' },
          { id: 'c-ai-quota', type: 'ai-quota', size: 'wide' },
          { id: 'c-sanitizer', type: 'text-sanitizer', size: 'wide' },
          { id: 'c-notes', type: 'notes', size: 'wide' },
          { id: 'c-devtools', type: 'dev-toolbox', size: 'wide' },
        ],
      },
      {
        id: 'board-life',
        name: '生活看板',
        icon: 'sparkles',
        cards: [
          { id: 'c-meals', type: 'meal-planner', size: 'large' },
          { id: 'c-hydration', type: 'hydration', size: 'sm' },
          { id: 'c-subs', type: 'subscriptions', size: 'wide' },
          { id: 'c-habits', type: 'habits', size: 'wide' },
          { id: 'c-calendar', type: 'calendar', size: 'sm' },
          { id: 'c-weather', type: 'weather', size: 'sm' },
          { id: 'c-countdowns', type: 'countdowns', size: 'sm' },
        ],
      },
    ],
    data: {
      shortcuts: [
        { id: 's1', title: 'GitHub', url: 'https://github.com', group: '常用', badge: 'GH' },
        { id: 's2', title: 'ChatGPT', url: 'https://chatgpt.com', group: 'AI', badge: 'AI' },
        { id: 's3', title: 'Gemini', url: 'https://gemini.google.com', group: 'AI', badge: 'GM' },
        { id: 's4', title: 'Bilibili', url: 'https://www.bilibili.com', group: '常用', badge: 'B站' },
        { id: 's5', title: 'Cloudflare', url: 'https://dash.cloudflare.com', group: '开发', badge: 'CF' },
        { id: 's6', title: 'Notion', url: 'https://www.notion.so', group: '常用', badge: 'N' },
        { id: 's7', title: 'Gmail', url: 'https://mail.google.com', group: '常用', badge: 'M' },
        { id: 's8', title: 'YouTube', url: 'https://www.youtube.com', group: '常用', badge: 'YT' },
        { id: 's9', title: 'MDN Docs', url: 'https://developer.mozilla.org', group: '开发', badge: 'MDN' },
        { id: 's10', title: 'Vercel', url: 'https://vercel.com', group: '开发', badge: 'VC' },
      ],
      agendaDate: today,
      agenda: [
        { id: 'a1', text: '把 newHomePage 装进 Chrome 新标签页', period: 'morning', done: false },
        { id: 'a2', text: '整理本周核心任务与优先级', period: 'afternoon', done: false },
        { id: 'a3', text: '晚间复盘今日进度，阅读 30 分钟', period: 'evening', done: false },
        { id: 'a4', text: '规划本月学习与个人项目清单（点击可查看或编辑完整内容）', period: 'backlog', done: false },
      ],
      followUps: [
        {
          id: 'f1',
          person: '李明',
          topic: '终版视觉稿确认与反馈',
          sinceDate: offsetDateISO(-6),
          dueDays: 3,
          done: false,
        },
        {
          id: 'f2',
          person: '阿凯',
          topic: 'API 接口字段联调进度',
          sinceDate: offsetDateISO(-2),
          dueDays: 4,
          done: false,
        },
        {
          id: 'f3',
          person: '陈姐',
          topic: '下周发布排期邮件回复',
          sinceDate: offsetDateISO(-1),
          dueDays: 3,
          done: false,
        },
      ],
      subscriptions: [
        {
          id: 'sub1',
          name: '视频大会员',
          price: 25,
          priceMonthly: 25,
          billingCycle: 'monthly',
          startDate: offsetDateISO(-27),
          durationMonths: null,
          billingDay: 3,
          paused: false,
          category: '影音',
        },
        {
          id: 'sub2',
          name: '云盘超级会员',
          price: 30,
          priceMonthly: 30,
          billingCycle: 'monthly',
          startDate: offsetDateISO(-50),
          durationMonths: 12,
          billingDay: 11,
          paused: false,
          category: '存储',
        },
        {
          id: 'sub3',
          name: '音乐黑胶 VIP',
          price: 15,
          priceMonthly: 15,
          billingCycle: 'monthly',
          startDate: offsetDateISO(-12),
          durationMonths: null,
          billingDay: 18,
          paused: false,
          category: '音乐',
        },
        {
          id: 'sub4',
          name: 'AI 效率助手月卡',
          price: 39,
          priceMonthly: 39,
          billingCycle: 'monthly',
          startDate: offsetDateISO(-6),
          durationMonths: 3,
          billingDay: 24,
          paused: false,
          category: '效率',
        },
      ],
      coffeePrice: 30,
      habits: [
        {
          id: 'h1',
          name: '早睡 (23:30前)',
          target: '23:30前',
          checks: { [offsetDateISO(-2)]: true, [offsetDateISO(-1)]: true },
        },
        {
          id: 'h2',
          name: '深度阅读',
          target: '30分钟',
          checks: { [offsetDateISO(-3)]: true, [offsetDateISO(-1)]: true, [today]: true },
        },
        {
          id: 'h3',
          name: '运动拉伸',
          target: '30分钟',
          checks: { [offsetDateISO(-2)]: true },
        },
      ],
      notes: [
        {
          id: 'n1',
          title: '灵感速记',
          content:
            '# newHomePage 使用技巧\n- 按 **⌘K / Ctrl+K** 秒搜 Chrome 书签、云端网址和卡片\n- 开启 **番茄钟** 会自动联动淡入白噪音\n- 右键任意卡片（或点右上角 `⋯`）调整尺寸与位置',
          updatedAt: Date.now(),
        },
        {
          id: 'n2',
          title: '临时剪贴板',
          content: '这里可以随手粘贴常用命令、代码片段或会议纪要，三端实时同步。',
          updatedAt: Date.now() - 60000,
        },
      ],
      countdowns: [
        { id: 'cd1', title: '发薪日', targetDate: offsetDateISO(12), emoji: '💰', annualRepeat: false },
        { id: 'cd2', title: '元旦小长假', targetDate: offsetDateISO(4), emoji: '🎉', annualRepeat: false },
        { id: 'cd3', title: '周年纪念日', targetDate: '2024-06-18', emoji: '❤️', annualRepeat: true },
      ],
      bodyProfile: {
        gender: 'male',
        age: 26,
        heightCm: 175,
        weightKg: 68,
        activity: 'moderate',
        goal: 'maintain',
      },
      meals: {
        todayPick: '鸡胸牛油果轻食碗',
        weekMeals: {},
        pool: [
          '鸡胸牛油果轻食碗',
          '照烧鸡腿饭',
          '滑蛋牛肉盖饭',
          '清蒸鲈鱼 + 糙米饭',
          '菌菇豆腐荞麦汤面',
          '三文鱼波奇饭',
          '番茄牛腩煲',
        ],
        foodLibrary: createDefaultFoodLibrary(),
        dailyLogs: {
          [today]: {
            breakfast: [
              { id: 'f-init-1', name: '水煮鸡蛋', unit: '1个(55g)', servings: 2, protein: 6.5, calories: 78, carbs: 0.6, fat: 5.3 },
              { id: 'f-init-2', name: '纯牛奶', unit: '250ml', servings: 1, protein: 8.2, calories: 155, carbs: 12, fat: 8.5 },
            ],
            lunch: [
              { id: 'f-init-3', name: '滑蛋牛肉盖饭', unit: '1份', servings: 1, protein: 32, calories: 620, carbs: 66, fat: 22 },
            ],
            dinner: [],
            snack: [],
          },
        },
      },
      hydration: {
        dailyMl: { [today]: 750 },
        logs: {
          [today]: [
            { id: 'h-init-1', ml: 250, time: '09:00' },
            { id: 'h-init-2', ml: 500, time: '11:30' },
          ],
        },
      },
      weather: {
        city: '杭州市',
        lat: 30.2741,
        lon: 120.1551,
        temp: 11,
        apparentTemp: 9,
        weatherCode: 2,
        windSpeed: 10,
        humidity: 62,
        sunrise: '06:51',
        sunset: '17:12',
        daily: [
          { date: today, code: 2, min: 6, max: 13, precipProb: 15, sunrise: '06:51', sunset: '17:12' },
          { date: offsetDateISO(1), code: 0, min: 5, max: 15, precipProb: 5 },
          { date: offsetDateISO(2), code: 61, min: 7, max: 12, precipProb: 75 },
          { date: offsetDateISO(3), code: 3, min: 6, max: 13, precipProb: 20 },
          { date: offsetDateISO(4), code: 0, min: 4, max: 14, precipProb: 10 },
          { date: offsetDateISO(5), code: 1, min: 5, max: 16, precipProb: 10 },
          { date: offsetDateISO(6), code: 2, min: 7, max: 15, precipProb: 25 },
        ],
        updatedAt: 0,
      },
      sound: {
        rain: 68,
        wind: 24,
        fire: 14,
        noise: 12,
        autoLinkPomodoro: true,
        pomodoroMinutes: 25,
        breakMinutes: 5,
        completedSessionsToday: 0,
        sessionsDate: today,
      },
      focusLog: {
        dailyMinutes: {},
        sessions: [],
      },
      sanitizerDraft:
        'https://www.bilibili.com/video/BV1h7UYzSEAD/?spm_id_from=333.1007.tianma.1-1-1&vd_source=abc123\n联系人：张明 13812345678，邮箱 test.demo@example.com\n在AI时代构建newHomePage第一屏，支持Chrome扩展和iOS访问。',
      aiQuotas: [
        {
          id: 'aiq-deepseek',
          name: 'DeepSeek API',
          providerType: 'deepseek',
          currency: 'CNY',
          balance: null,
          status: 'idle',
          pinnedToIsland: true,
        },
        {
          id: 'aiq-claude',
          name: 'Claude / Antigravity 额度',
          providerType: 'manual',
          currency: '%',
          balance: 80,
          used: 20,
          total: 100,
          resetCycle: '每 5 小时滚动重置',
          status: 'ok',
          pinnedToIsland: false,
        },
      ],
      snippets: [
        {
          id: 'snip-1',
          label: '常用指令',
          content: 'npm run build',
          pinned: true,
          createdAt: Date.now() - 120000,
          copiedCount: 0,
        },
        {
          id: 'snip-2',
          label: '快捷提示',
          content: '按 Alt + P 可随时一键开启/关闭「演示保护」隐私模糊模式',
          pinned: false,
          createdAt: Date.now() - 60000,
          copiedCount: 0,
        },
      ],
      island: {
        pills: ['clock', 'weather', 'pomodoro', 'audio', 'hydration', 'protein', 'todo'],
        mountedCardIds: ['c-agenda', 'c-sound', 'c-hydration', 'c-meals', 'c-snippets', 'c-ai-quota'],
      },
    },
  };
}
