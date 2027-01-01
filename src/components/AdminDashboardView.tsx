import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  Ban,
  Check,
  CheckCircle2,
  Copy,
  Database,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  RefreshCw,
  Search,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Unlock,
  Users,
  X,
} from 'lucide-react';
import {
  fetchAdminOverview,
  loginAccount,
  updateAdminRegisterCode,
  updateAdminUserStatus,
  type AdminAuditEvent,
  type AdminOverviewData,
} from '../services/authService';
import { DEFAULT_CLOUD_ORIGIN } from '../services/shareService';
import { isExtensionRuntime } from '../services/storage';
import { useApp } from '../store/AppContext';
import { Logo } from './Logo';

interface AdminDashboardViewProps {
  standalone?: boolean;
  onClose?: () => void;
}

type EventFilter = 'all' | 'login' | 'security' | 'system';

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 KB';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatDateTime(ts?: number): string {
  if (!ts) return '—';
  const d = new Date(ts);
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const mi = String(d.getMinutes()).padStart(2, '0');
  return `${mm}-${dd} ${hh}:${mi}`;
}

function describeEvent(type: AdminAuditEvent['type']): {
  label: string;
  tone: 'success' | 'danger' | 'warn' | 'accent';
} {
  switch (type) {
    case 'login_ok':
      return { label: '登录成功', tone: 'success' };
    case 'login_fail':
      return { label: '密码错误', tone: 'warn' };
    case 'login_locked':
      return { label: '15分钟冷却锁定', tone: 'danger' };
    case 'register_ok':
      return { label: '新用户注册', tone: 'accent' };
    case 'register_blocked':
      return { label: '拦截非法注册', tone: 'danger' };
    case 'share_created':
      return { label: '生成分享链接', tone: 'accent' };
    case 'admin_action':
      return { label: '管理操作', tone: 'warn' };
  }
}

export const AdminDashboardView: React.FC<AdminDashboardViewProps> = ({
  standalone = false,
  onClose,
}) => {
  const { authSession, setAuthSession } = useApp();
  const [data, setData] = useState<AdminOverviewData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');

  // Standalone login fields when not logged in
  const [loginUser, setLoginUser] = useState('');
  const [loginPwd, setLoginPwd] = useState('');
  const [loginBusy, setLoginBusy] = useState(false);

  // Security gate editor
  const [showPlainCode, setShowPlainCode] = useState(false);
  const [codeDraft, setCodeDraft] = useState('');
  const [editingCode, setEditingCode] = useState(false);
  const [savingGate, setSavingGate] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);

  // Filters
  const [userSearch, setUserSearch] = useState('');
  const [eventFilter, setEventFilter] = useState<EventFilter>('all');
  const [busyUser, setBusyUser] = useState<string | null>(null);
  const [hoveredDay, setHoveredDay] = useState<string | null>(null);

  const showNotice = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(''), 2600);
  };

  const loadData = useCallback(async () => {
    if (!authSession) return;
    setLoading(true);
    setError('');
    try {
      const res = await fetchAdminOverview(authSession);
      setData(res);
      setCodeDraft(res.security.registerCodePlain || '');
    } catch (err) {
      setError(err instanceof Error ? err.message : '加载后台统计失败');
    } finally {
      setLoading(false);
    }
  }, [authSession]);

  useEffect(() => {
    if (authSession) {
      void loadData();
    }
  }, [authSession, loadData]);

  const handleAdminLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginBusy(true);
    setError('');
    try {
      const endpoint = isExtensionRuntime() ? DEFAULT_CLOUD_ORIGIN : '';
      const session = await loginAccount({ username: loginUser, password: loginPwd, endpoint });
      await setAuthSession(session, 'none');
      setLoginPwd('');
    } catch (err) {
      setError(err instanceof Error ? err.message : '登录失败');
    } finally {
      setLoginBusy(false);
    }
  };

  const handleGateAction = async (payload: {
    enabled?: boolean;
    code?: string;
    regenerate?: boolean;
  }) => {
    if (!authSession) return;
    setSavingGate(true);
    setError('');
    try {
      const updated = await updateAdminRegisterCode(authSession, payload);
      setCodeDraft(updated.registerCodePlain);
      setEditingCode(false);
      showNotice(
        payload.regenerate
          ? `已生成新邀请码：${updated.registerCodePlain}`
          : updated.registerGateEnabled
            ? '注册邀请码门禁已更新并生效'
            : '已临时关闭注册邀请码门禁'
      );
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : '更新门禁失败');
    } finally {
      setSavingGate(false);
    }
  };

  const handleUserAction = async (
    username: string,
    action: 'disable' | 'enable' | 'unlock'
  ) => {
    if (!authSession) return;
    setBusyUser(username);
    setError('');
    try {
      await updateAdminUserStatus(authSession, { username, action });
      showNotice(
        action === 'unlock'
          ? `已解除 ${username} 的登录冷却锁定`
          : action === 'disable'
            ? `已暂停账号 ${username} 的访问权限`
            : `已恢复账号 ${username}`
      );
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : '操作失败');
    } finally {
      setBusyUser(null);
    }
  };

  const filteredUsers = useMemo(() => {
    if (!data) return [];
    const q = userSearch.trim().toLowerCase();
    if (!q) return data.users;
    return data.users.filter(
      (u) =>
        u.username.toLowerCase().includes(q) ||
        u.displayName.toLowerCase().includes(q) ||
        u.lastLoginIp.toLowerCase().includes(q) ||
        u.lastLoginDevice.toLowerCase().includes(q)
    );
  }, [data, userSearch]);

  const filteredEvents = useMemo(() => {
    if (!data) return [];
    return data.recentEvents.filter((ev) => {
      if (eventFilter === 'all') return true;
      if (eventFilter === 'login') return ev.type === 'login_ok';
      if (eventFilter === 'security') {
        return (
          ev.type === 'login_fail' ||
          ev.type === 'login_locked' ||
          ev.type === 'register_blocked'
        );
      }
      return (
        ev.type === 'register_ok' ||
        ev.type === 'share_created' ||
        ev.type === 'admin_action'
      );
    });
  }, [data, eventFilter]);

  const maxDayTotal = useMemo(() => {
    if (!data) return 1;
    return Math.max(
      1,
      ...data.dailyStats.map(
        (d) => d.syncPuts + d.syncGets + d.logins + d.aiBalanceCalls + d.loginFails + d.registerBlocked
      )
    );
  }, [data]);

  const mainHomeUrl = window.location.href.split('?')[0].split('#')[0];

  const shellContent = (
    <div className={standalone ? 'max-w-6xl mx-auto px-4 sm:px-6 py-6 space-y-5' : 'space-y-5'}>
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Logo size={32} showWordmark={false} />
          <div>
            <h1 className="text-base sm:text-lg font-bold text-[var(--nhp-text)] flex items-center gap-2">
              <Shield className="w-4 h-4 text-[var(--nhp-accent)]" />
              newHomePage 后台管理系统
            </h1>
            <p className="text-xs text-[var(--nhp-muted)]">
              全站流量监控 · 用户登录与使用明细 · 注册邀请码门禁 · 防爆破安全审计
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {authSession && (
            <button
              type="button"
              onClick={() => void loadData()}
              disabled={loading}
              className="px-3 py-1.5 rounded-xl nhp-surface text-xs font-medium text-[var(--nhp-text)] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              刷新数据
            </button>
          )}
          {standalone ? (
            <a
              href={mainHomeUrl}
              className="px-3 py-1.5 rounded-xl nhp-surface text-xs font-medium text-[var(--nhp-text)] inline-flex items-center gap-1.5"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> 返回首页
            </a>
          ) : (
            onClose && (
              <button
                type="button"
                onClick={onClose}
                className="w-8 h-8 rounded-full nhp-tile inline-flex items-center justify-center text-[var(--nhp-muted)] hover:text-[var(--nhp-text)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )
          )}
        </div>
      </div>

      {toast && (
        <div
          className="rounded-2xl px-4 py-2.5 text-xs font-medium flex items-center gap-2"
          style={{ background: 'var(--nhp-success-soft)', color: 'var(--nhp-success)' }}
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          {toast}
        </div>
      )}

      {error && (
        <div
          className="rounded-2xl px-4 py-3 text-xs font-medium flex items-center gap-2"
          style={{ background: 'var(--nhp-danger-soft)', color: 'var(--nhp-danger)' }}
        >
          <AlertTriangle className="w-4 h-4 shrink-0" />
          {error}
        </div>
      )}

      {/* Not logged in -> Inline Admin Login Gate */}
      {!authSession ? (
        <div className="nhp-surface rounded-3xl p-6 max-w-md mx-auto space-y-4">
          <div className="text-center space-y-1">
            <div
              className="w-11 h-11 rounded-2xl mx-auto flex items-center justify-center mb-2"
              style={{ background: 'var(--nhp-accent-soft)', color: 'var(--nhp-accent)' }}
            >
              <Lock className="w-5 h-5" />
            </div>
            <h2 className="text-base font-bold text-[var(--nhp-text)]">请登录管理员账号</h2>
            <p className="text-xs text-[var(--nhp-muted)]">
              仅 `NHP_ADMIN_USERS` 指定的管理员账号可查看流量统计与管理用户
            </p>
          </div>
          <form onSubmit={handleAdminLogin} className="space-y-3 text-xs">
            <input
              type="text"
              required
              autoComplete="username"
              value={loginUser}
              onChange={(e) => setLoginUser(e.target.value)}
              placeholder="管理员账号"
              className="w-full px-3 py-2.5 rounded-xl nhp-tile text-[var(--nhp-text)] outline-none"
            />
            <input
              type="password"
              required
              autoComplete="current-password"
              value={loginPwd}
              onChange={(e) => setLoginPwd(e.target.value)}
              placeholder="密码"
              className="w-full px-3 py-2.5 rounded-xl nhp-tile text-[var(--nhp-text)] outline-none"
            />
            <button
              type="submit"
              disabled={loginBusy}
              className="w-full py-2.5 rounded-xl font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
              style={{ background: 'var(--nhp-accent)', color: 'var(--nhp-accent-fg)' }}
            >
              {loginBusy && <Loader2 className="w-4 h-4 animate-spin" />}
              登录进入管理后台
            </button>
          </form>
        </div>
      ) : loading && !data ? (
        <div className="nhp-surface rounded-3xl py-16 text-center text-xs text-[var(--nhp-muted)] flex flex-col items-center gap-2">
          <Loader2 className="w-6 h-6 animate-spin text-[var(--nhp-accent)]" />
          正在加载全站流量与用户统计…
        </div>
      ) : data ? (
        <>
          {/* 1. KPI Metric Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="nhp-surface rounded-2xl p-4 space-y-1">
              <div className="flex items-center justify-between text-xs text-[var(--nhp-muted)]">
                <span>注册用户</span>
                <Users className="w-4 h-4 text-[var(--nhp-accent)]" />
              </div>
              <div className="text-2xl font-bold tabular-nums text-[var(--nhp-text)]">
                {data.summary.totalUsers}
              </div>
              <div className="text-[11px] text-[var(--nhp-muted)] tabular-nums">
                今日活跃 {data.summary.activeUsersToday} · 7日活跃 {data.summary.activeUsers7d}
              </div>
            </div>

            <div className="nhp-surface rounded-2xl p-4 space-y-1">
              <div className="flex items-center justify-between text-xs text-[var(--nhp-muted)]">
                <span>今日流量交互</span>
                <Activity className="w-4 h-4 text-[var(--nhp-accent)]" />
              </div>
              <div className="text-2xl font-bold tabular-nums text-[var(--nhp-text)]">
                {data.summary.syncOpsToday + data.summary.loginsToday}
              </div>
              <div className="text-[11px] text-[var(--nhp-muted)] tabular-nums">
                同步 {data.summary.syncOpsToday} · 登录 {data.summary.loginsToday} · 14日总计 {data.summary.totalRequests14d}
              </div>
            </div>

            <div className="nhp-surface rounded-2xl p-4 space-y-1">
              <div className="flex items-center justify-between text-xs text-[var(--nhp-muted)]">
                <span>安全拦截</span>
                <ShieldAlert
                  className="w-4 h-4"
                  style={{
                    color:
                      data.summary.blockedToday > 0 ? 'var(--nhp-danger)' : 'var(--nhp-success)',
                  }}
                />
              </div>
              <div className="text-2xl font-bold tabular-nums text-[var(--nhp-text)]">
                {data.summary.blockedToday}
              </div>
              <div className="text-[11px] text-[var(--nhp-muted)] tabular-nums">
                当前冷却锁定 {data.summary.activeLockoutsCount} · 5次错密锁15分
              </div>
            </div>

            <div className="nhp-surface rounded-2xl p-4 space-y-1">
              <div className="flex items-center justify-between text-xs text-[var(--nhp-muted)]">
                <span>云端存储占用</span>
                <Database className="w-4 h-4 text-[var(--nhp-accent)]" />
              </div>
              <div className="text-2xl font-bold tabular-nums text-[var(--nhp-text)]">
                {formatBytes(data.summary.totalStorageBytes)}
              </div>
              <div className="text-[11px] text-[var(--nhp-muted)] tabular-nums">
                有效好友分享链接 {data.summary.activeShareLinks} 个
              </div>
            </div>
          </div>

          {/* 2. 14-Day Traffic Chart + Security Gate Panel */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            {/* 14-Day Traffic Trend */}
            <div className="lg:col-span-7 nhp-surface rounded-2xl p-4 flex flex-col justify-between gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-bold text-[var(--nhp-text)]">近 14 天使用流量趋势</h2>
                  <p className="text-[11px] text-[var(--nhp-muted)]">
                    统计每日云同步写入/拉取、用户登录、AI 查余额与安全拦截
                  </p>
                </div>
                <div className="flex items-center gap-3 text-[10px] text-[var(--nhp-muted)]">
                  <span className="inline-flex items-center gap-1">
                    <span className="w-2.5 h-2.5 rounded-sm" style={{ background: 'var(--nhp-accent)' }} />
                    同步/AI
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="w-2.5 h-2.5 rounded-sm" style={{ background: 'var(--nhp-success)' }} />
                    登录
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="w-2.5 h-2.5 rounded-sm" style={{ background: 'var(--nhp-danger)' }} />
                    拦截
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-14 gap-1.5 items-end h-36 pt-4 px-1">
                {data.dailyStats.map((d) => {
                  const ops = d.syncPuts + d.syncGets + d.aiBalanceCalls;
                  const sec = d.loginFails + d.registerBlocked;
                  const total = ops + d.logins + sec;
                  const totalH = total > 0 ? Math.max(10, Math.round((total / maxDayTotal) * 100)) : 4;
                  const isHov = hoveredDay === d.date;
                  return (
                    <div
                      key={d.date}
                      onMouseEnter={() => setHoveredDay(d.date)}
                      onMouseLeave={() => setHoveredDay(null)}
                      className="flex flex-col items-center gap-1 h-full justify-end cursor-pointer"
                      title={`${d.date}: 同步 ${d.syncPuts}写/${d.syncGets}读, 登录 ${d.logins}, 拦截 ${sec}, 活跃 ${d.activeUserCount}人`}
                    >
                      <div
                        className={`w-full rounded-t-md overflow-hidden flex flex-col justify-end transition-opacity ${
                          isHov ? 'opacity-100 ring-1 ring-[var(--nhp-accent)]' : 'opacity-90'
                        }`}
                        style={{
                          height: `${totalH}%`,
                          background: total === 0 ? 'var(--nhp-tile)' : 'transparent',
                        }}
                      >
                        {sec > 0 && (
                          <div
                            style={{
                              height: `${Math.max(12, Math.round((sec / total) * 100))}%`,
                              background: 'var(--nhp-danger)',
                            }}
                          />
                        )}
                        {d.logins > 0 && (
                          <div
                            style={{
                              height: `${Math.max(12, Math.round((d.logins / total) * 100))}%`,
                              background: 'var(--nhp-success)',
                            }}
                          />
                        )}
                        {ops > 0 && (
                          <div
                            style={{
                              height: `${Math.max(12, Math.round((ops / total) * 100))}%`,
                              background: 'var(--nhp-accent)',
                            }}
                          />
                        )}
                      </div>
                      <span className="text-[9px] text-[var(--nhp-muted)] tabular-nums">
                        {d.date.slice(8)}
                      </span>
                    </div>
                  );
                })}
              </div>

              {(() => {
                const focusDay =
                  data.dailyStats.find((d) => d.date === hoveredDay) ||
                  data.dailyStats[data.dailyStats.length - 1];
                return (
                  <div className="nhp-tile rounded-xl px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--nhp-muted)] tabular-nums">
                    <span className="font-semibold text-[var(--nhp-text)]">{focusDay.date}</span>
                    <span>
                      活跃 <strong className="text-[var(--nhp-text)]">{focusDay.activeUserCount}</strong> 人 ·
                      同步 <strong className="text-[var(--nhp-text)]">{focusDay.syncPuts}</strong> 写 /{' '}
                      <strong className="text-[var(--nhp-text)]">{focusDay.syncGets}</strong> 读 ·
                      登录 <strong className="text-[var(--nhp-text)]">{focusDay.logins}</strong> ·
                      AI查余额 <strong className="text-[var(--nhp-text)]">{focusDay.aiBalanceCalls}</strong> ·
                      拦截 <strong style={{ color: focusDay.loginFails + focusDay.registerBlocked > 0 ? 'var(--nhp-danger)' : undefined }}>
                        {focusDay.loginFails + focusDay.registerBlocked}
                      </strong>
                    </span>
                  </div>
                );
              })()}
            </div>

            {/* Security Gate & Invite Code Control */}
            <div className="lg:col-span-5 nhp-surface rounded-2xl p-4 flex flex-col justify-between gap-3 text-xs">
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-sm font-bold text-[var(--nhp-text)] flex items-center gap-1.5">
                    <KeyRound className="w-4 h-4 text-[var(--nhp-accent)]" />
                    注册邀请码门禁
                  </h2>
                  <span
                    className="px-2 py-0.5 rounded-full text-[10px] font-semibold"
                    style={
                      data.security.registerGateEnabled
                        ? { background: 'var(--nhp-success-soft)', color: 'var(--nhp-success)' }
                        : { background: 'var(--nhp-danger-soft)', color: 'var(--nhp-danger)' }
                    }
                  >
                    {data.security.registerGateEnabled ? '已开启拦截' : '已关闭（开放注册）'}
                  </span>
                </div>

                <p className="text-[11px] text-[var(--nhp-muted)] leading-relaxed">
                  开启后，仅凭下方邀请码或你本人登录后生成的专属 <code className="px-1 rounded nhp-tile">/?invite=...</code> 好友链接方可注册新账号；老账号多端登录不受任何影响。
                </p>

                {/* Active Code Display */}
                <div className="nhp-tile rounded-xl p-3 space-y-2">
                  <div className="flex items-center justify-between text-[11px] text-[var(--nhp-muted)]">
                    <span>
                      当前有效邀请码（来源：
                      {data.security.registerCodeSource === 'override'
                        ? '后台实时配置'
                        : data.security.registerCodeSource === 'env'
                          ? 'Cloudflare 环境变量'
                          : '未配置'}
                      ）
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowPlainCode((v) => !v)}
                      className="inline-flex items-center gap-1 hover:text-[var(--nhp-text)] cursor-pointer"
                    >
                      {showPlainCode ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      {showPlainCode ? '隐藏' : '明文'}
                    </button>
                  </div>

                  {editingCode ? (
                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        value={codeDraft}
                        onChange={(e) => setCodeDraft(e.target.value)}
                        placeholder="输入新邀请码（至少4位）"
                        className="flex-1 px-2.5 py-1.5 rounded-lg bg-[var(--nhp-card)] border border-[var(--nhp-accent)] font-mono text-xs text-[var(--nhp-text)] outline-none"
                      />
                      <button
                        type="button"
                        disabled={savingGate}
                        onClick={() => void handleGateAction({ enabled: true, code: codeDraft })}
                        className="px-2.5 py-1.5 rounded-lg font-semibold cursor-pointer"
                        style={{ background: 'var(--nhp-accent)', color: 'var(--nhp-accent-fg)' }}
                      >
                        保存
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingCode(false)}
                        className="px-2 py-1.5 rounded-lg bg-[var(--nhp-card)] text-[var(--nhp-muted)] cursor-pointer"
                      >
                        取消
                      </button>
                    </div>
                  ) : (
                    <div className="flex items-center justify-between gap-2">
                      <code className="font-mono font-bold text-sm text-[var(--nhp-text)] tracking-wide">
                        {showPlainCode
                          ? data.security.registerCodePlain || '（未设置）'
                          : data.security.registerCodeMasked || '（未设置）'}
                      </code>
                      {data.security.registerCodePlain && (
                        <button
                          type="button"
                          onClick={async () => {
                            await navigator.clipboard
                              .writeText(data.security.registerCodePlain)
                              .catch(() => {});
                            setCopiedCode(true);
                            window.setTimeout(() => setCopiedCode(false), 1500);
                          }}
                          className="px-2.5 py-1 rounded-lg bg-[var(--nhp-card)] text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer"
                        >
                          {copiedCode ? (
                            <Check className="w-3 h-3 text-[var(--nhp-success)]" />
                          ) : (
                            <Copy className="w-3 h-3" />
                          )}
                          {copiedCode ? '已复制' : '复制'}
                        </button>
                      )}
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    disabled={savingGate}
                    onClick={() => void handleGateAction({ enabled: true, regenerate: true })}
                    className="px-2.5 py-1.5 rounded-xl font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                    style={{ background: 'var(--nhp-accent)', color: 'var(--nhp-accent-fg)' }}
                  >
                    <Sparkles className="w-3.5 h-3.5" /> 随机换码
                  </button>
                  <button
                    type="button"
                    disabled={savingGate}
                    onClick={() => {
                      setCodeDraft(data.security.registerCodePlain || '');
                      setEditingCode(true);
                    }}
                    className="px-2.5 py-1.5 rounded-xl nhp-tile text-[var(--nhp-text)] font-medium cursor-pointer"
                  >
                    自定义码
                  </button>
                  <button
                    type="button"
                    disabled={savingGate}
                    onClick={() =>
                      void handleGateAction({ enabled: !data.security.registerGateEnabled })
                    }
                    className="px-2.5 py-1.5 rounded-xl nhp-tile text-[var(--nhp-muted)] hover:text-[var(--nhp-text)] cursor-pointer"
                  >
                    {data.security.registerGateEnabled ? '临时关闭门禁' : '重新开启门禁'}
                  </button>
                </div>
              </div>

              {/* Brute-Force Policy Summary */}
              <div
                className="rounded-xl p-2.5 text-[11px] flex items-center gap-2"
                style={{ background: 'var(--nhp-success-soft)', color: 'var(--nhp-success)' }}
              >
                <ShieldCheck className="w-4 h-4 shrink-0" />
                <span>
                  防爆破策略已启用：同账号或同 IP 连续输错{' '}
                  <strong>{data.security.maxLoginAttempts}</strong> 次密码自动冷却{' '}
                  <strong>{data.security.lockoutMinutes}</strong> 分钟。
                </span>
              </div>
            </div>
          </div>

          {/* 3. Users Login & Usage Table */}
          <div className="nhp-surface rounded-2xl p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-[var(--nhp-text)]">
                  用户登录与使用明细（{filteredUsers.length}）
                </h2>
                <p className="text-[11px] text-[var(--nhp-muted)]">
                  展示各账号登录频次、最近活跃设备/IP、云同步次数、卡片数与存储占用（不展示私人文本内容）
                </p>
              </div>
              <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl nhp-tile text-xs w-full sm:w-56">
                <Search className="w-3.5 h-3.5 text-[var(--nhp-muted)] shrink-0" />
                <input
                  type="text"
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                  placeholder="搜账号 / 昵称 / IP / 设备…"
                  className="flex-1 bg-transparent border-0 outline-none text-[var(--nhp-text)] placeholder:text-[var(--nhp-muted)]"
                />
              </div>
            </div>

            <div className="overflow-x-auto nhp-scroll">
              <table className="w-full text-left border-collapse text-xs min-w-[760px]">
                <thead>
                  <tr className="border-b border-[var(--nhp-border)] text-[11px] text-[var(--nhp-muted)]">
                    <th className="py-2 pr-3 font-medium">用户</th>
                    <th className="py-2 px-2 font-medium">注册来源</th>
                    <th className="py-2 px-2 font-medium">登录 / 最近活跃</th>
                    <th className="py-2 px-2 font-medium">最近设备与 IP</th>
                    <th className="py-2 px-2 font-medium">使用指标</th>
                    <th className="py-2 px-2 font-medium">状态</th>
                    <th className="py-2 pl-2 text-right font-medium">操作</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--nhp-border)]">
                  {filteredUsers.map((u) => {
                    const isSelf = u.username === authSession.user.username;
                    const busy = busyUser === u.username;
                    return (
                      <tr key={u.uid} className="hover:bg-[var(--nhp-tile)]/40">
                        <td className="py-2.5 pr-3">
                          <div className="flex items-center gap-2">
                            <span
                              className="w-7 h-7 rounded-lg flex items-center justify-center text-[11px] font-bold shrink-0"
                              style={{ background: 'var(--nhp-accent-soft)', color: 'var(--nhp-accent)' }}
                            >
                              {(u.displayName || u.username).slice(0, 1).toUpperCase()}
                            </span>
                            <div>
                              <div className="font-semibold text-[var(--nhp-text)] flex items-center gap-1">
                                {u.displayName}
                                {u.isAdmin && (
                                  <span
                                    className="text-[9px] px-1.5 py-0.2 rounded-full font-semibold"
                                    style={{ background: 'var(--nhp-accent)', color: 'var(--nhp-accent-fg)' }}
                                  >
                                    管理员
                                  </span>
                                )}
                              </div>
                              <div className="text-[11px] text-[var(--nhp-muted)] font-mono">
                                {u.username}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="py-2.5 px-2 text-[11px] text-[var(--nhp-muted)]">
                          <div>{u.registeredVia}</div>
                          <div className="text-[10px] opacity-75">创建 {formatDateTime(u.createdAt)}</div>
                        </td>
                        <td className="py-2.5 px-2 tabular-nums">
                          <div className="text-[var(--nhp-text)] font-medium">
                            登录 {u.loginCount} 次
                          </div>
                          <div className="text-[10px] text-[var(--nhp-muted)]">
                            活跃 {formatDateTime(u.lastActiveAt)}
                          </div>
                        </td>
                        <td className="py-2.5 px-2 text-[11px]">
                          <div className="text-[var(--nhp-text)]">{u.lastLoginDevice || '—'}</div>
                          <div className="text-[10px] text-[var(--nhp-muted)] font-mono">
                            {u.lastLoginIp || '—'}
                            {u.lastLoginCountry ? ` (${u.lastLoginCountry})` : ''}
                          </div>
                        </td>
                        <td className="py-2.5 px-2 text-[11px] tabular-nums">
                          <div className="text-[var(--nhp-text)]">
                            {u.boardCount} 看板 · {u.cardCount} 卡片 · {u.todoCount} 待办
                          </div>
                          <div className="text-[10px] text-[var(--nhp-muted)]">
                            同步 {u.syncPuts}写/{u.syncGets}读 · 专注 {u.focusMinutesTotal}m ·{' '}
                            {formatBytes(u.payloadBytes)}
                          </div>
                        </td>
                        <td className="py-2.5 px-2">
                          {u.disabled ? (
                            <span
                              className="px-2 py-0.5 rounded-full text-[10px] font-semibold"
                              style={{ background: 'var(--nhp-danger-soft)', color: 'var(--nhp-danger)' }}
                            >
                              已禁用
                            </span>
                          ) : u.isLocked ? (
                            <span
                              className="px-2 py-0.5 rounded-full text-[10px] font-semibold"
                              style={{ background: 'var(--nhp-danger-soft)', color: 'var(--nhp-danger)' }}
                            >
                              冷却锁定
                            </span>
                          ) : (
                            <span
                              className="px-2 py-0.5 rounded-full text-[10px] font-semibold"
                              style={{ background: 'var(--nhp-success-soft)', color: 'var(--nhp-success)' }}
                            >
                              正常
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 pl-2 text-right">
                          <div className="inline-flex items-center gap-1">
                            {u.isLocked && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => void handleUserAction(u.username, 'unlock')}
                                className="px-2 py-1 rounded-lg nhp-tile text-[11px] text-[var(--nhp-accent)] inline-flex items-center gap-1 cursor-pointer"
                              >
                                <Unlock className="w-3 h-3" /> 解锁
                              </button>
                            )}
                            {!isSelf && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() =>
                                  void handleUserAction(u.username, u.disabled ? 'enable' : 'disable')
                                }
                                className="px-2 py-1 rounded-lg nhp-tile text-[11px] inline-flex items-center gap-1 cursor-pointer"
                                style={{
                                  color: u.disabled ? 'var(--nhp-success)' : 'var(--nhp-danger)',
                                }}
                              >
                                <Ban className="w-3 h-3" />
                                {u.disabled ? '恢复' : '禁用'}
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* 4. Recent Login & Security Audit Stream */}
          <div className="nhp-surface rounded-2xl p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-[var(--nhp-text)]">
                最近登录与安全审计日志（{filteredEvents.length}）
              </h2>
              <div className="flex items-center gap-1 nhp-tile p-1 rounded-xl text-[11px]">
                {(
                  [
                    ['all', '全部'],
                    ['login', '登录'],
                    ['security', '安全拦截'],
                    ['system', '注册与管理'],
                  ] as Array<[EventFilter, string]>
                ).map(([k, label]) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setEventFilter(k)}
                    className="px-2.5 py-1 rounded-lg font-medium cursor-pointer"
                    style={
                      eventFilter === k
                        ? { background: 'var(--nhp-card)', color: 'var(--nhp-accent)' }
                        : { color: 'var(--nhp-muted)' }
                    }
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {filteredEvents.length === 0 ? (
              <div className="py-8 text-center text-xs text-[var(--nhp-muted)]">
                暂无匹配的审计记录
              </div>
            ) : (
              <div className="max-h-72 overflow-y-auto nhp-scroll space-y-1.5 pr-1">
                {filteredEvents.map((ev, idx) => {
                  const meta = describeEvent(ev.type);
                  const pillStyle =
                    meta.tone === 'success'
                      ? { background: 'var(--nhp-success-soft)', color: 'var(--nhp-success)' }
                      : meta.tone === 'danger'
                        ? { background: 'var(--nhp-danger-soft)', color: 'var(--nhp-danger)' }
                        : { background: 'var(--nhp-accent-soft)', color: 'var(--nhp-accent)' };
                  return (
                    <div
                      key={`${ev.ts}-${idx}`}
                      className="nhp-tile rounded-xl px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="px-2 py-0.5 rounded-md text-[10px] font-semibold shrink-0"
                          style={pillStyle}
                        >
                          {meta.label}
                        </span>
                        <span className="font-mono font-semibold text-[var(--nhp-text)] shrink-0">
                          {ev.username}
                        </span>
                        <span className="text-[11px] text-[var(--nhp-muted)] truncate">
                          {ev.detail}
                        </span>
                      </div>
                      <div className="flex items-center gap-2.5 text-[10px] text-[var(--nhp-muted)] tabular-nums shrink-0">
                        <span>{ev.device}</span>
                        <span className="font-mono">
                          {ev.ip}
                          {ev.country ? ` (${ev.country})` : ''}
                        </span>
                        <span>{formatDateTime(ev.ts)}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </>
      ) : null}
    </div>
  );

  if (standalone) {
    return <div className="min-h-screen pb-10">{shellContent}</div>;
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-3 sm:p-5"
      onClick={onClose}
    >
      <div
        className="nhp-modal w-full max-w-5xl max-h-[90vh] rounded-3xl overflow-y-auto nhp-scroll p-5"
        onClick={(e) => e.stopPropagation()}
      >
        {shellContent}
      </div>
    </div>
  );
};
