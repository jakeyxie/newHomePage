export type CardSize = 'sm' | 'wide' | 'large' | 'tall';

export type BuiltInCardType =
  | 'shortcuts'
  | 'daily-agenda'
  | 'sound-pomodoro'
  | 'focus-heatmap'
  | 'follow-ups'
  | 'text-sanitizer'
  | 'notes'
  | 'dev-toolbox'
  | 'subscriptions'
  | 'habits'
  | 'calendar'
  | 'weather'
  | 'countdowns'
  | 'meal-planner'
  | 'hydration'
  | 'ai-quota'
  | 'snippets';

export type CardType = BuiltInCardType | 'custom-ai';

export interface CustomAICardDefinition {
  title: string;
  description: string;
  html: string;
  css: string;
  js: string;
  data?: Record<string, unknown>;
}

export interface CardInstance {
  id: string;
  type: CardType;
  size: CardSize;
  title?: string;
  custom?: CustomAICardDefinition;
}

export interface Board {
  id: string;
  name: string;
  icon: string;
  cards: CardInstance[];
}

export type ThemeMode = 'cream' | 'dark' | 'glass';

export type AmbientEffect = 'none' | 'rain' | 'snow' | 'auto';

export interface ThemeConfig {
  mode: ThemeMode;
  accent: string;
  wallpaperId: string;
  customWallpaperUrl: string;
  glassBlur: number;
  glassOpacity: number;
  ambientEffect?: AmbientEffect;
}

// --- Card Data Schemas ---

export interface ShortcutItem {
  id: string;
  title: string;
  url: string;
  group: string;
  badge?: string;
}

export type AgendaPeriod = 'backlog' | 'morning' | 'afternoon' | 'evening';

export interface AgendaItem {
  id: string;
  text: string;
  detail?: string;
  period: AgendaPeriod;
  done: boolean;
  dueDate?: string; // YYYY-MM-DD (syncs to CalendarCard)
  remindTime?: string; // HH:mm (24h alarm time)
  alarmEnabled?: boolean;
  snoozedUntil?: number; // epoch ms when snoozed
  lastAlertedKey?: string; // prevents duplicate trigger for same datetime
  createdAt?: number;
}

export interface FollowUpItem {
  id: string;
  person: string;
  topic: string;
  sinceDate: string; // YYYY-MM-DD
  dueDays: number;
  done: boolean;
}

export type SubscriptionCycle = 'monthly' | 'quarterly' | 'semiannual' | 'yearly';

export interface SubscriptionItem {
  id: string;
  name: string;
  priceMonthly: number; // kept for legacy compatibility; synced to effective monthly cost
  price?: number; // actual billed amount per billingCycle
  billingCycle?: SubscriptionCycle;
  startDate?: string; // YYYY-MM-DD
  durationMonths?: number | null; // null/undefined = auto-renew ongoing; > 0 = fixed duration months
  billingDay: number; // 1-31 (auto-derived from startDate if present)
  paused: boolean;
  category: string;
}

export interface HabitItem {
  id: string;
  name: string;
  target: string;
  checks: Record<string, boolean>; // key: YYYY-MM-DD
}

export interface NoteItem {
  id: string;
  title: string;
  content: string;
  updatedAt: number;
}

export interface CountdownItem {
  id: string;
  title: string;
  targetDate: string; // YYYY-MM-DD (or origin date when annualRepeat is true)
  emoji: string;
  annualRepeat?: boolean; // true = 每年周年纪念日模式
}

export type MealSlot = 'breakfast' | 'lunch' | 'dinner' | 'snack';

export type FoodCategory = '高蛋白' | '主食' | '中式正餐' | '蔬果轻食' | '饮品加餐' | '自定义';

export interface FoodLibraryItem {
  id: string;
  name: string;
  category: FoodCategory;
  unit: string;
  protein: number;
  calories: number;
  carbs: number;
  fat: number;
  favorite?: boolean;
}

export interface FoodEntry {
  id: string;
  name: string;
  unit: string;
  servings: number;
  protein: number; // grams per serving
  calories: number; // kcal per serving
  carbs: number; // grams per serving
  fat: number; // grams per serving
}

export interface DayMeals {
  breakfast: FoodEntry[];
  lunch: FoodEntry[];
  dinner: FoodEntry[];
  snack: FoodEntry[];
}

export interface BodyProfile {
  gender: 'male' | 'female';
  age: number;
  heightCm: number;
  weightKg: number;
  activity: 'sedentary' | 'light' | 'moderate' | 'active';
  goal: 'cut' | 'maintain' | 'bulk';
  customProteinG?: number;
  customWaterMl?: number;
}

export interface WeightLogEntry {
  date: string; // YYYY-MM-DD
  weightKg: number;
}

export interface SavedAIReport {
  id: string;
  createdAt: number;
  rangeLabel: string;
  content: string;
}

export interface MealPlanData {
  todayPick: string;
  weekMeals: Record<string, string>; // legacy compatibility
  pool: string[];
  dailyLogs: Record<string, DayMeals>; // key: YYYY-MM-DD
  foodLibrary?: FoodLibraryItem[]; // user-editable, favoritable, deletable personal food library
  dietMemoryNote?: string; // long-term preferences, allergies, training goals for AI context
  weightLog?: WeightLogEntry[]; // long-term body weight tracking
  aiReports?: SavedAIReport[]; // saved AI holistic analysis reports
  aiAdvice?: string;
  aiAdviceDate?: string;
}

export interface HydrationLogEntry {
  id: string;
  ml: number;
  time: string; // HH:mm
}

export interface HydrationData {
  dailyMl: Record<string, number>; // YYYY-MM-DD -> total ml
  logs: Record<string, HydrationLogEntry[]>; // YYYY-MM-DD -> sip timeline
}

export interface WeatherCache {
  city: string;
  lat: number;
  lon: number;
  temp: number;
  apparentTemp: number;
  weatherCode: number;
  windSpeed: number;
  humidity?: number;
  sunrise?: string; // HH:mm
  sunset?: string; // HH:mm
  daily: Array<{
    date: string;
    code: number;
    min: number;
    max: number;
    precipProb?: number;
    sunrise?: string;
    sunset?: string;
  }>;
  updatedAt: number;
}

export type AIQuotaProviderType =
  | 'deepseek'
  | 'openrouter'
  | 'moonshot'
  | 'siliconflow'
  | 'newapi'
  | 'manual';

export interface AIQuotaItem {
  id: string;
  name: string;
  providerType: AIQuotaProviderType;
  baseUrl?: string; // required for newapi / custom relay
  userId?: string; // optional New-Api-User header
  currency: string; // 'CNY' | 'USD' | '%'
  balance?: number | null; // remaining balance or remaining %
  used?: number | null;
  total?: number | null;
  resetCycle?: string; // e.g. '每月 1 日重置' / '5 小时滚动'
  resetAt?: string; // optional ISO or YYYY-MM-DD HH:mm
  status: 'idle' | 'ok' | 'error';
  errorMsg?: string;
  lastCheckedAt?: number;
  pinnedToIsland?: boolean;
}

export interface SnippetItem {
  id: string;
  content: string;
  label?: string;
  pinned: boolean;
  createdAt: number;
  copiedCount?: number;
}

export type IslandPillWidgetId =
  | 'clock'
  | 'weather'
  | 'pomodoro'
  | 'audio'
  | 'hydration'
  | 'protein'
  | 'todo'
  | 'countdown'
  | 'ai-quota'
  | 'habits';

export interface IslandConfig {
  pills: IslandPillWidgetId[];
  mountedCardIds: string[];
}

export interface SoundConfig {
  rain: number;
  wind: number;
  fire: number;
  noise: number;
  autoLinkPomodoro: boolean;
  pomodoroMinutes: number;
  breakMinutes: number;
  completedSessionsToday: number;
  sessionsDate: string;
}

export interface FocusSession {
  id: string;
  date: string; // YYYY-MM-DD
  minutes: number;
  label: string;
  completedAt: number;
}

export interface FocusLogData {
  dailyMinutes: Record<string, number>; // YYYY-MM-DD -> total minutes
  sessions: FocusSession[];
}

export interface ShareTemplatePayload {
  schema: 'newhomepage-share/v1';
  fromName: string;
  welcomeNote: string;
  createdAt: number;
  theme: ThemeConfig;
  boards: Board[];
  shortcuts?: ShortcutItem[];
}

export interface SearchEngine {
  id: string;
  name: string;
  shortcut: string;
  urlTemplate: string;
  placeholder: string;
}

export interface CardDataStore {
  shortcuts: ShortcutItem[];
  agenda: AgendaItem[];
  agendaDate: string;
  followUps: FollowUpItem[];
  subscriptions: SubscriptionItem[];
  coffeePrice: number;
  habits: HabitItem[];
  notes: NoteItem[];
  countdowns: CountdownItem[];
  bodyProfile: BodyProfile;
  meals: MealPlanData;
  hydration: HydrationData;
  weather: WeatherCache;
  sound: SoundConfig;
  focusLog: FocusLogData;
  sanitizerDraft: string;
  aiQuotas: AIQuotaItem[];
  snippets: SnippetItem[];
  island: IslandConfig;
}

export type SyncProviderType = 'none' | 'account' | 'cloudflare' | 'supabase' | 'webdav';

export interface AuthUser {
  uid: string;
  username: string;
  displayName: string;
  isAdmin?: boolean;
}

export interface AuthSession {
  token: string;
  user: AuthUser;
  endpoint: string; // Cloudflare origin (empty on same-origin PWA)
}

export interface SyncConfig {
  provider: SyncProviderType;
  endpoint: string; // Cloudflare URL (optional on same-origin PWA) | Supabase URL | WebDAV URL
  token: string; // Sync passphrase / token
  supabaseAnonKey?: string;
  webdavUsername?: string;
  autoSync: boolean;
}

export interface AIConfig {
  baseUrl: string;
  apiKey: string;
  model: string;
}

export interface PersistedAppState {
  version: number;
  updatedAt: number;
  activeBoardId: string;
  searchEngineId: string;
  boards: Board[];
  theme: ThemeConfig;
  data: CardDataStore;
}

export type SyncStatusState = 'idle' | 'syncing' | 'synced' | 'offline' | 'error';

export interface SyncStatusInfo {
  state: SyncStatusState;
  lastSyncedAt: number | null;
  message?: string;
}
