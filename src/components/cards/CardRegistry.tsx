import React from 'react';
import {
  BarChart3,
  Calendar,
  CheckSquare,
  ClipboardList,
  Clock,
  CloudSun,
  Code2,
  Cpu,
  CreditCard,
  Droplets,
  Eraser,
  Flame,
  Globe,
  Headphones,
  Hourglass,
  NotebookPen,
  Sparkles,
  UtensilsCrossed,
} from 'lucide-react';
import type { BuiltInCardType, CardInstance, CardSize } from '../../types';
import { AIQuotaCard } from './AIQuotaCard';
import { CalendarCard } from './CalendarCard';
import { CountdownCard } from './CountdownCard';
import { CustomAICard } from './CustomAICard';
import { DailyAgendaCard } from './DailyAgendaCard';
import { DevToolboxCard } from './DevToolboxCard';
import { FocusHeatmapCard } from './FocusHeatmapCard';
import { FollowUpCard } from './FollowUpCard';
import { HabitMatrixCard } from './HabitMatrixCard';
import { HydrationCard } from './HydrationCard';
import { MealPlannerCard } from './MealPlannerCard';
import { NotesCard } from './NotesCard';
import { ShortcutsCard } from './ShortcutsCard';
import { SnippetShelfCard } from './SnippetShelfCard';
import { SoundPomodoroCard } from './SoundPomodoroCard';
import { SubscriptionCard } from './SubscriptionCard';
import { TextSanitizerCard } from './TextSanitizerCard';
import { WeatherCard } from './WeatherCard';

export interface CardCatalogMeta {
  type: BuiltInCardType;
  title: string;
  description: string;
  category: '效率工作' | '专注与工具' | '生活日常';
  defaultSize: CardSize;
  icon: React.ReactNode;
}

export const CARD_CATALOG: CardCatalogMeta[] = [
  {
    type: 'daily-agenda',
    title: '待办清单',
    description: '总待办池 + 今日要事（上午/下午/晚上）双视图，长文本自动省略点击看详情',
    category: '效率工作',
    defaultSize: 'wide',
    icon: <CheckSquare className="w-3.5 h-3.5" />,
  },
  {
    type: 'sound-pomodoro',
    title: '白噪音 × 番茄钟',
    description: '离线 Web Audio 4轨自然声景 + 实时频谱 + 专注自动联动',
    category: '专注与工具',
    defaultSize: 'wide',
    icon: <Headphones className="w-3.5 h-3.5" />,
  },
  {
    type: 'focus-heatmap',
    title: '年度专注热力图',
    description: '全年 52 周专注时长显示板（番茄 ToDo 风格），汇总总小时数、连胜天数并支持补记',
    category: '专注与工具',
    defaultSize: 'large',
    icon: <BarChart3 className="w-3.5 h-3.5" />,
  },
  {
    type: 'shortcuts',
    title: '云端快捷网址',
    description: 'Chrome、iPhone、iPad 三端同步的分组常用入口',
    category: '效率工作',
    defaultSize: 'wide',
    icon: <Globe className="w-3.5 h-3.5" />,
  },
  {
    type: 'text-sanitizer',
    title: '文本·链接洗白机',
    description: '一键去除追踪参数、修 PDF 乱换行、中英加空格与隐私打码',
    category: '专注与工具',
    defaultSize: 'wide',
    icon: <Eraser className="w-3.5 h-3.5" />,
  },
  {
    type: 'follow-ups',
    title: '在等谁',
    description: '追踪等待回复事项，超期自动标红置顶提醒',
    category: '效率工作',
    defaultSize: 'sm',
    icon: <Clock className="w-3.5 h-3.5" />,
  },
  {
    type: 'notes',
    title: 'Markdown 便签',
    description: '多便签切换、支持 Markdown 预览与跨端同步剪贴板',
    category: '效率工作',
    defaultSize: 'sm',
    icon: <NotebookPen className="w-3.5 h-3.5" />,
  },
  {
    type: 'dev-toolbox',
    title: '开发者百宝箱',
    description: 'JSON 美化压缩、Unix 时间戳、Base64/URL 编解码与离线二维码',
    category: '专注与工具',
    defaultSize: 'sm',
    icon: <Code2 className="w-3.5 h-3.5" />,
  },
  {
    type: 'subscriptions',
    title: '订阅刺客雷达',
    description: '支持按月/季/半年/年收费、开始日期与持续时长，自动到期识别与编辑',
    category: '生活日常',
    defaultSize: 'wide',
    icon: <CreditCard className="w-3.5 h-3.5" />,
  },
  {
    type: 'habits',
    title: '每周习惯打卡',
    description: '周一至周日可视化打卡矩阵与周完成率统计',
    category: '生活日常',
    defaultSize: 'large',
    icon: <Flame className="w-3.5 h-3.5" />,
  },
  {
    type: 'ai-quota',
    title: 'AI 额度监控',
    description: '实时监控 DeepSeek / OpenRouter / Kimi / 硅基流动 / New API 中转余额及手动订阅额度，可钉在灵动岛',
    category: '专注与工具',
    defaultSize: 'wide',
    icon: <Cpu className="w-3.5 h-3.5" />,
  },
  {
    type: 'snippets',
    title: '快捷文本暂存条',
    description: '三端云同步剪贴板收藏夹：一键从剪贴板存入、置顶高频命令与文案、点一下即复制',
    category: '效率工作',
    defaultSize: 'sm',
    icon: <ClipboardList className="w-3.5 h-3.5" />,
  },
  {
    type: 'weather',
    title: '实时天气',
    description: '免 Key 实时天气、城市搜索、日出日落时间、降水概率与 7 日温差预报',
    category: '生活日常',
    defaultSize: 'sm',
    icon: <CloudSun className="w-3.5 h-3.5" />,
  },
  {
    type: 'calendar',
    title: '月历卡片',
    description: '极简月历、今日暖橙高亮并自动标记倒数日',
    category: '生活日常',
    defaultSize: 'sm',
    icon: <Calendar className="w-3.5 h-3.5" />,
  },
  {
    type: 'countdowns',
    title: '倒数日 & 进度条',
    description: '今日/本周/今年自动刷新进度条 + 可编辑倒数日与每年周年纪念日',
    category: '生活日常',
    defaultSize: 'sm',
    icon: <Hourglass className="w-3.5 h-3.5" />,
  },
  {
    type: 'meal-planner',
    title: '营养餐单',
    description: '一日多餐 + 蛋白质最高优先级追踪 + 身高体重推荐 + 50+ 食物库与 AI 估算',
    category: '生活日常',
    defaultSize: 'large',
    icon: <UtensilsCrossed className="w-3.5 h-3.5" />,
  },
  {
    type: 'hydration',
    title: '每日喝水打卡',
    description: '结合身高体重科学推荐饮水量，快捷记杯、进度环与 7 天达标追踪',
    category: '生活日常',
    defaultSize: 'sm',
    icon: <Droplets className="w-3.5 h-3.5" />,
  },
];

export function renderCardContent(card: CardInstance): {
  title: string;
  icon: React.ReactNode;
  headerRight?: React.ReactNode;
  body: React.ReactNode;
} {
  if (card.type === 'custom-ai') {
    return {
      title: card.custom?.title || 'AI 自定义卡片',
      icon: <Sparkles className="w-3.5 h-3.5" />,
      headerRight: (
        <span
          className="text-[10px] font-medium px-1.5 py-0.5 rounded-md"
          style={{ background: 'var(--nhp-accent-soft)', color: 'var(--nhp-accent)' }}
        >
          AI 卡片
        </span>
      ),
      body: <CustomAICard card={card} />,
    };
  }

  const meta = CARD_CATALOG.find((m) => m.type === card.type);
  const title = meta?.title || card.type;
  const icon = meta?.icon || <Sparkles className="w-3.5 h-3.5" />;

  switch (card.type) {
    case 'daily-agenda':
      return { title, icon, body: <DailyAgendaCard /> };
    case 'sound-pomodoro':
      return { title, icon, body: <SoundPomodoroCard /> };
    case 'focus-heatmap':
      return { title, icon, body: <FocusHeatmapCard /> };
    case 'shortcuts':
      return { title, icon, body: <ShortcutsCard /> };
    case 'text-sanitizer':
      return { title, icon, body: <TextSanitizerCard /> };
    case 'follow-ups':
      return { title, icon, body: <FollowUpCard /> };
    case 'notes':
      return { title, icon, body: <NotesCard /> };
    case 'dev-toolbox':
      return { title, icon, body: <DevToolboxCard /> };
    case 'subscriptions':
      return { title, icon, body: <SubscriptionCard /> };
    case 'habits':
      return { title, icon, body: <HabitMatrixCard /> };
    case 'weather':
      return { title, icon, body: <WeatherCard /> };
    case 'calendar':
      return { title, icon, body: <CalendarCard /> };
    case 'countdowns':
      return { title, icon, body: <CountdownCard /> };
    case 'meal-planner':
      return { title, icon, body: <MealPlannerCard /> };
    case 'hydration':
      return { title, icon, body: <HydrationCard /> };
    case 'ai-quota':
      return { title, icon, body: <AIQuotaCard /> };
    case 'snippets':
      return { title, icon, body: <SnippetShelfCard /> };
  }
}
