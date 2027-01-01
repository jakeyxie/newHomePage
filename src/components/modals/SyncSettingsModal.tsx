import React, { useEffect, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Cloud,
  Copy,
  Download,
  HardDrive,
  History,
  KeyRound,
  Loader2,
  LogOut,
  RefreshCw,
  RotateCcw,
  Shield,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  UserCheck,
  UserPlus,
  X,
} from 'lucide-react';
import {
  changeAccountPassword,
  fetchAuthConfig,
  fetchCloudBackups,
  fetchCurrentUser,
  importLegacySyncData,
  loginAccount,
  registerAccount,
  resetAccountPassword,
  restoreCloudBackup,
  type CloudBackupItem,
} from '../../services/authService';
import { DEFAULT_CLOUD_ORIGIN } from '../../services/shareService';
import { isExtensionRuntime } from '../../services/storage';
import { createSyncProvider } from '../../services/sync/manager';
import { useApp } from '../../store/AppContext';
import type { SyncConfig, SyncProviderType } from '../../types';

interface SyncSettingsModalProps {
  open: boolean;
  onClose: () => void;
  onOpenAdmin?: () => void;
  onOpenAIExport?: () => void;
}

type ModalSection = 'account' | 'advanced';
type AuthSubTab = 'login' | 'register' | 'reset';

export const SyncSettingsModal: React.FC<SyncSettingsModalProps> = ({
  open,
  onClose,
  onOpenAdmin,
  onOpenAIExport,
}) => {
  const {
    state,
    authSession,
    setAuthSession,
    replaceStateFromRemote,
    syncConfig,
    syncStatus,
    updateSyncConfig,
    syncNow,
    exportBackupJson,
    importBackupJson,
    renameBoard,
    deleteBoard,
    resetAllToDefaults,
  } = useApp();

  const [section, setSection] = useState<ModalSection>('account');
  const [authTab, setAuthTab] = useState<AuthSubTab>('login');

  // Auth form fields
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [registerCode, setRegisterCode] = useState('');
  const [requireRegisterCode, setRequireRegisterCode] = useState(true);
  const [recoveryInput, setRecoveryInput] = useState('');
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState('');
  const [authSuccess, setAuthSuccess] = useState('');
  const [freshRecoveryCode, setFreshRecoveryCode] = useState('');
  const [copiedRec, setCopiedRec] = useState(false);

  const isExt = isExtensionRuntime();
  const cloudEndpoint = isExt ? DEFAULT_CLOUD_ORIGIN : '';

  // Refresh invite-gate status and admin role when opening modal
  useEffect(() => {
    if (!open) return;
    fetchAuthConfig(cloudEndpoint).then((cfg) => setRequireRegisterCode(cfg.requireRegisterCode));
    if (authSession && authSession.user.isAdmin === undefined) {
      fetchCurrentUser(authSession).then((u) => {
        if (u && typeof u.isAdmin === 'boolean') {
          void setAuthSession({ ...authSession, user: u }, 'none');
        }
      });
    }
  }, [open, cloudEndpoint, authSession, setAuthSession]);

  // Change password & Legacy migration inside logged-in view
  const [showChangePwd, setShowChangePwd] = useState(false);
  const [oldPwd, setOldPwd] = useState('');
  const [newPwd, setNewPwd] = useState('');
  const [showLegacyImport, setShowLegacyImport] = useState(false);
  const [legacyToken, setLegacyToken] = useState(syncConfig.token || '');
  const [showBackups, setShowBackups] = useState(false);
  const [backups, setBackups] = useState<CloudBackupItem[]>([]);
  const [loadingBackups, setLoadingBackups] = useState(false);

  // Advanced pluggable sync draft
  const [draft, setDraft] = useState<SyncConfig>(syncConfig);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string } | null>(null);
  const [backupMsg, setBackupMsg] = useState('');

  if (!open) return null;

  const saveDraft = (next: SyncConfig) => {
    setDraft(next);
    updateSyncConfig(next);
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthBusy(true);
    setAuthError('');
    setAuthSuccess('');
    try {
      const session = await loginAccount({ username, password, endpoint: cloudEndpoint });
      await setAuthSession(session, 'pull');
      setPassword('');
      setAuthSuccess(`欢迎回来，${session.user.displayName}！已自动同步你的三端数据。`);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : '登录失败');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthBusy(true);
    setAuthError('');
    setAuthSuccess('');
    try {
      const { session, recoveryCode } = await registerAccount({
        username,
        password,
        displayName,
        registerCode,
        endpoint: cloudEndpoint,
      });
      await setAuthSession(session, 'push');
      setPassword('');
      setRegisterCode('');
      setFreshRecoveryCode(recoveryCode);
      setAuthSuccess('注册成功！已把你当前的首页数据自动上传至你的个人云空间。');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : '注册失败');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthBusy(true);
    setAuthError('');
    setAuthSuccess('');
    try {
      const { session, recoveryCode } = await resetAccountPassword({
        username,
        recoveryCode: recoveryInput,
        newPassword: password,
        endpoint: cloudEndpoint,
      });
      await setAuthSession(session, 'pull');
      setPassword('');
      setRecoveryInput('');
      setFreshRecoveryCode(recoveryCode);
      setAuthSuccess('密码已重置并自动登录，你的所有数据完好无损！请保存下方新的恢复码。');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : '重置失败');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authSession) return;
    setAuthBusy(true);
    setAuthError('');
    setAuthSuccess('');
    try {
      const updated = await changeAccountPassword({
        session: authSession,
        currentPassword: oldPwd,
        newPassword: newPwd,
      });
      await setAuthSession(updated, 'none');
      setOldPwd('');
      setNewPwd('');
      setShowChangePwd(false);
      setAuthSuccess('密码已修改，旧设备令牌已自动失效，所有云端数据完好保留！');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : '修改密码失败');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleLoadBackups = async () => {
    if (!authSession) return;
    const nextOpen = !showBackups;
    setShowBackups(nextOpen);
    setShowChangePwd(false);
    setShowLegacyImport(false);
    if (!nextOpen) return;
    setLoadingBackups(true);
    setAuthError('');
    try {
      const list = await fetchCloudBackups(authSession);
      setBackups(list);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : '加载云端快照失败');
    } finally {
      setLoadingBackups(false);
    }
  };

  const handleRestoreSnapshot = async (b: CloudBackupItem) => {
    if (!authSession) return;
    if (!window.confirm(`确定恢复云端快照「${b.label}」吗？恢复后会同步覆盖各端当前状态。`)) return;
    setAuthBusy(true);
    setAuthError('');
    setAuthSuccess('');
    try {
      const res = await restoreCloudBackup(authSession, b.key);
      replaceStateFromRemote(res.state);
      setAuthSuccess(`已恢复云端快照（含 ${b.cardCount} 张卡片、${b.mealDays} 天饮食记录、${b.todoCount} 条待办）！`);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : '恢复快照失败');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleImportLegacy = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authSession) return;
    setAuthBusy(true);
    setAuthError('');
    setAuthSuccess('');
    try {
      const res = await importLegacySyncData({ session: authSession, legacyToken });
      replaceStateFromRemote(res.state);
      setShowLegacyImport(false);
      setAuthSuccess('迁移成功！旧同步口令里的全部看板与卡片已无缝迁入你的账号。');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : '迁移失败');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleTestAdvanced = async () => {
    updateSyncConfig(draft);
    const provider = createSyncProvider(draft, authSession);
    if (!provider) {
      setTestResult({ ok: true, message: '当前为纯本地模式（数据保存在当前设备）' });
      return;
    }
    setTesting(true);
    setTestResult(null);
    const res = await provider.testConnection();
    setTestResult(res);
    setTesting(false);
  };

  const handleExport = () => {
    const json = exportBackupJson();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `newhomepage-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setBackupMsg('已导出完整 JSON 备份');
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const res = importBackupJson(String(reader.result || ''));
      setBackupMsg(res.message);
    };
    reader.readAsText(file);
  };

  const advancedProviders: Array<{ id: SyncProviderType; name: string; tag: string }> = [
    { id: 'cloudflare', name: '旧版同步口令', tag: 'Cloudflare KV' },
    { id: 'supabase', name: 'Supabase', tag: 'Postgres' },
    { id: 'webdav', name: 'WebDAV', tag: '坚果云/自建' },
    { id: 'none', name: '仅本地存储', tag: '离线' },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 backdrop-blur-sm p-3 sm:p-5"
      onClick={onClose}
    >
      <div
        className="nhp-modal w-full max-w-2xl max-h-[88vh] rounded-3xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--nhp-border)]">
          <div>
            <h3 className="text-base font-bold text-[var(--nhp-text)] flex items-center gap-2">
              <Cloud className="w-4 h-4 text-[var(--nhp-accent)]" />
              账号登录与三端云同步
            </h3>
            <p className="text-xs text-[var(--nhp-muted)] mt-0.5">
              {isExt ? 'Chrome 桌面扩展' : 'Web / iOS PWA'} · PBKDF2 加密认证 · 电脑 / iPhone / iPad 登录即同步
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full nhp-tile inline-flex items-center justify-center text-[var(--nhp-muted)] hover:text-[var(--nhp-text)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Section Tabs */}
        <div className="px-5 pt-3 pb-2 border-b border-[var(--nhp-border)] flex items-center gap-1.5 text-xs">
          <button
            type="button"
            onClick={() => setSection('account')}
            className="px-3 py-1.5 rounded-xl font-semibold cursor-pointer"
            style={
              section === 'account'
                ? { background: 'var(--nhp-accent-soft)', color: 'var(--nhp-accent)' }
                : { color: 'var(--nhp-muted)' }
            }
          >
            账号登录（推荐）
          </button>
          <button
            type="button"
            onClick={() => setSection('advanced')}
            className="px-3 py-1.5 rounded-xl font-semibold cursor-pointer"
            style={
              section === 'advanced'
                ? { background: 'var(--nhp-accent-soft)', color: 'var(--nhp-accent)' }
                : { color: 'var(--nhp-muted)' }
            }
          >
            高级同步 / 看板管理 / JSON 备份
          </button>
        </div>

        <div className="flex-1 overflow-y-auto nhp-scroll p-5 space-y-5 text-xs">
          {section === 'account' ? (
            <>
              {/* Recovery Code Banner (shown right after register / reset) */}
              {freshRecoveryCode && (
                <div
                  className="rounded-2xl p-3.5 space-y-2 border"
                  style={{
                    background: 'var(--nhp-accent-soft)',
                    borderColor: 'var(--nhp-accent)',
                  }}
                >
                  <div className="font-bold text-[var(--nhp-text)] flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-[var(--nhp-accent)]" />
                    请妥善保存你的一次性安全恢复码（用于忘记密码时重置）
                  </div>
                  <div className="flex items-center gap-2">
                    <code className="flex-1 px-3 py-2 rounded-xl bg-[var(--nhp-card)] font-mono font-bold text-sm text-[var(--nhp-text)]">
                      {freshRecoveryCode}
                    </code>
                    <button
                      type="button"
                      onClick={async () => {
                        await navigator.clipboard.writeText(freshRecoveryCode).catch(() => {});
                        setCopiedRec(true);
                        window.setTimeout(() => setCopiedRec(false), 1600);
                      }}
                      className="px-3 py-2 rounded-xl font-semibold inline-flex items-center gap-1 cursor-pointer shrink-0"
                      style={{ background: 'var(--nhp-accent)', color: 'var(--nhp-accent-fg)' }}
                    >
                      {copiedRec ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      {copiedRec ? '已复制' : '复制恢复码'}
                    </button>
                  </div>
                </div>
              )}

              {authError && (
                <div
                  className="rounded-xl p-2.5 text-xs"
                  style={{ background: 'var(--nhp-danger-soft)', color: 'var(--nhp-danger)' }}
                >
                  {authError}
                </div>
              )}
              {authSuccess && (
                <div
                  className="rounded-xl p-2.5 text-xs"
                  style={{ background: 'var(--nhp-success-soft)', color: 'var(--nhp-success)' }}
                >
                  {authSuccess}
                </div>
              )}

              {authSession ? (
                /* Logged-in Profile & Cloud Sync Controls */
                <div className="space-y-4">
                  <div className="nhp-tile rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div
                        className="w-11 h-11 rounded-2xl flex items-center justify-center text-base font-bold shrink-0"
                        style={{ background: 'var(--nhp-accent)', color: 'var(--nhp-accent-fg)' }}
                      >
                        {(authSession.user.displayName || authSession.user.username)
                          .slice(0, 1)
                          .toUpperCase()}
                      </div>
                      <div>
                        <div className="text-sm font-bold text-[var(--nhp-text)] flex items-center gap-1.5">
                          {authSession.user.displayName}
                          <span
                            className="text-[10px] font-semibold px-2 py-0.5 rounded-full"
                            style={{ background: 'var(--nhp-success-soft)', color: 'var(--nhp-success)' }}
                          >
                            已开启三端同步
                          </span>
                        </div>
                        <div className="text-[11px] text-[var(--nhp-muted)] mt-0.5">
                          登录账号：{authSession.user.username}
                          {syncStatus.lastSyncedAt &&
                            ` · 最近同步 ${new Date(syncStatus.lastSyncedAt).toLocaleTimeString('zh-CN', { hour12: false })}`}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void syncNow(false)}
                        className="px-3.5 py-2 rounded-xl font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                        style={{ background: 'var(--nhp-accent)', color: 'var(--nhp-accent-fg)' }}
                      >
                        <RefreshCw
                          className={`w-3.5 h-3.5 ${syncStatus.state === 'syncing' ? 'animate-spin' : ''}`}
                        />
                        立即同步
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          void setAuthSession(null);
                          setFreshRecoveryCode('');
                          setAuthSuccess('');
                        }}
                        className="px-3 py-2 rounded-xl bg-[var(--nhp-card)] text-[var(--nhp-muted)] hover:text-[var(--nhp-danger)] inline-flex items-center gap-1 cursor-pointer"
                      >
                        <LogOut className="w-3.5 h-3.5" /> 退出
                      </button>
                    </div>
                  </div>

                  {/* Admin Console Quick Entry (visible only to admin users) */}
                  {authSession.user.isAdmin && onOpenAdmin && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenAdmin();
                      }}
                      className="w-full nhp-tile rounded-2xl p-3.5 text-left flex items-center justify-between gap-3 cursor-pointer border border-[var(--nhp-accent)]/40"
                    >
                      <div className="flex items-center gap-2.5">
                        <span
                          className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0"
                          style={{ background: 'var(--nhp-accent)', color: 'var(--nhp-accent-fg)' }}
                        >
                          <Shield className="w-4 h-4" />
                        </span>
                        <div>
                          <div className="font-bold text-[var(--nhp-text)]">打开后台管理系统</div>
                          <div className="text-[11px] text-[var(--nhp-muted)]">
                            查看全站流量、用户登录与活跃设备、管理注册邀请码与安全审计
                          </div>
                        </div>
                      </div>
                      <span
                        className="px-2.5 py-1 rounded-lg text-[11px] font-semibold shrink-0"
                        style={{ background: 'var(--nhp-accent-soft)', color: 'var(--nhp-accent)' }}
                      >
                        进入后台 →
                      </span>
                    </button>
                  )}

                  {/* Quick Account Actions */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {onOpenAIExport && (
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onOpenAIExport();
                        }}
                        className="nhp-tile rounded-2xl p-3 text-left flex items-center gap-2.5 cursor-pointer"
                      >
                        <Sparkles className="w-4 h-4 text-[var(--nhp-accent)] shrink-0" />
                        <div>
                          <div className="font-semibold text-[var(--nhp-text)]">导出总体数据给 AI 分析</div>
                          <div className="text-[11px] text-[var(--nhp-muted)]">汇总长期饮食/饮水/专注/习惯一键发 AI</div>
                        </div>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => void handleLoadBackups()}
                      className="nhp-tile rounded-2xl p-3 text-left flex items-center gap-2.5 cursor-pointer"
                    >
                      <History className="w-4 h-4 text-[var(--nhp-accent)] shrink-0" />
                      <div>
                        <div className="font-semibold text-[var(--nhp-text)]">云端历史快照（时光机）</div>
                        <div className="text-[11px] text-[var(--nhp-muted)]">防误删自动留存快照，随时一键回滚恢复</div>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setShowChangePwd((v) => !v);
                        setShowLegacyImport(false);
                        setShowBackups(false);
                      }}
                      className="nhp-tile rounded-2xl p-3 text-left flex items-center gap-2.5 cursor-pointer"
                    >
                      <KeyRound className="w-4 h-4 text-[var(--nhp-accent)] shrink-0" />
                      <div>
                        <div className="font-semibold text-[var(--nhp-text)]">修改登录密码</div>
                        <div className="text-[11px] text-[var(--nhp-muted)]">改密码不影响你的任何云端数据</div>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setShowLegacyImport((v) => !v);
                        setShowChangePwd(false);
                        setShowBackups(false);
                      }}
                      className="nhp-tile rounded-2xl p-3 text-left flex items-center gap-2.5 cursor-pointer"
                    >
                      <Cloud className="w-4 h-4 text-[var(--nhp-accent)] shrink-0" />
                      <div>
                        <div className="font-semibold text-[var(--nhp-text)]">迁移旧同步口令数据</div>
                        <div className="text-[11px] text-[var(--nhp-muted)]">把旧版口令云端数据一键合并到本账号</div>
                      </div>
                    </button>
                  </div>

                  {showBackups && (
                    <div className="nhp-tile rounded-2xl p-3.5 space-y-2.5">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-[var(--nhp-text)]">
                          云端自动保护快照（保留 45 天）
                        </span>
                        {loadingBackups && <Loader2 className="w-3.5 h-3.5 animate-spin text-[var(--nhp-accent)]" />}
                      </div>
                      {backups.length === 0 && !loadingBackups ? (
                        <div className="text-[11px] text-[var(--nhp-muted)]">
                          暂无历史快照（后续每日同步时系统会自动为你留档）
                        </div>
                      ) : (
                        <div className="space-y-1.5 max-h-48 overflow-y-auto nhp-scroll">
                          {backups.map((b) => (
                            <div
                              key={b.key}
                              className="bg-[var(--nhp-card)] rounded-xl px-3 py-2 flex items-center justify-between gap-2"
                            >
                              <div className="min-w-0">
                                <div className="font-semibold text-[var(--nhp-text)] truncate">
                                  {b.label} · {b.updatedAt ? new Date(b.updatedAt).toLocaleString('zh-CN') : ''}
                                </div>
                                <div className="text-[10px] text-[var(--nhp-muted)] tabular-nums">
                                  {b.cardCount} 张卡片 · {b.todoCount} 待办 · {b.mealDays} 天饮食 · 专注 {b.focusMinutesTotal}m ·{' '}
                                  {(b.bytes / 1024).toFixed(1)} KB
                                </div>
                              </div>
                              <button
                                type="button"
                                disabled={authBusy}
                                onClick={() => void handleRestoreSnapshot(b)}
                                className="px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer shrink-0"
                                style={{ background: 'var(--nhp-accent-soft)', color: 'var(--nhp-accent)' }}
                              >
                                一键恢复
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {showChangePwd && (
                    <form onSubmit={handleChangePassword} className="nhp-tile rounded-2xl p-3.5 space-y-2.5">
                      <div className="font-semibold text-[var(--nhp-text)]">修改密码</div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <input
                          type="password"
                          required
                          value={oldPwd}
                          onChange={(e) => setOldPwd(e.target.value)}
                          placeholder="输入当前密码"
                          className="px-3 py-2 rounded-xl bg-[var(--nhp-card)] border border-[var(--nhp-border)] text-[var(--nhp-text)] outline-none"
                        />
                        <input
                          type="password"
                          required
                          minLength={6}
                          value={newPwd}
                          onChange={(e) => setNewPwd(e.target.value)}
                          placeholder="输入新密码（至少 6 位）"
                          className="px-3 py-2 rounded-xl bg-[var(--nhp-card)] border border-[var(--nhp-border)] text-[var(--nhp-text)] outline-none"
                        />
                      </div>
                      <div className="flex justify-end">
                        <button
                          type="submit"
                          disabled={authBusy}
                          className="px-4 py-1.5 rounded-xl font-semibold cursor-pointer disabled:opacity-50"
                          style={{ background: 'var(--nhp-accent)', color: 'var(--nhp-accent-fg)' }}
                        >
                          {authBusy ? '保存中…' : '确认修改密码'}
                        </button>
                      </div>
                    </form>
                  )}

                  {showLegacyImport && (
                    <form onSubmit={handleImportLegacy} className="nhp-tile rounded-2xl p-3.5 space-y-2.5">
                      <div className="font-semibold text-[var(--nhp-text)]">导入旧版同步口令云端数据</div>
                      <div className="flex items-center gap-2">
                        <input
                          type="password"
                          required
                          value={legacyToken}
                          onChange={(e) => setLegacyToken(e.target.value)}
                          placeholder="输入你之前使用的旧同步口令…"
                          className="flex-1 px-3 py-2 rounded-xl bg-[var(--nhp-card)] border border-[var(--nhp-border)] text-[var(--nhp-text)] outline-none"
                        />
                        <button
                          type="submit"
                          disabled={authBusy}
                          className="px-4 py-2 rounded-xl font-semibold cursor-pointer shrink-0 disabled:opacity-50"
                          style={{ background: 'var(--nhp-accent)', color: 'var(--nhp-accent-fg)' }}
                        >
                          {authBusy ? '迁移中…' : '一键导入'}
                        </button>
                      </div>
                    </form>
                  )}
                </div>
              ) : (
                /* Logged-out: Login / Register / Reset Tabs */
                <div className="space-y-4">
                  <div className="inline-flex items-center gap-1 nhp-tile p-1 rounded-xl">
                    <button
                      type="button"
                      onClick={() => {
                        setAuthTab('login');
                        setAuthError('');
                      }}
                      className="px-3 py-1.5 rounded-lg font-semibold inline-flex items-center gap-1 cursor-pointer"
                      style={
                        authTab === 'login'
                          ? { background: 'var(--nhp-card)', color: 'var(--nhp-accent)' }
                          : { color: 'var(--nhp-muted)' }
                      }
                    >
                      <UserCheck className="w-3.5 h-3.5" /> 账号登录
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setAuthTab('register');
                        setAuthError('');
                      }}
                      className="px-3 py-1.5 rounded-lg font-semibold inline-flex items-center gap-1 cursor-pointer"
                      style={
                        authTab === 'register'
                          ? { background: 'var(--nhp-card)', color: 'var(--nhp-accent)' }
                          : { color: 'var(--nhp-muted)' }
                      }
                    >
                      <UserPlus className="w-3.5 h-3.5" /> 注册新账号
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setAuthTab('reset');
                        setAuthError('');
                      }}
                      className="px-3 py-1.5 rounded-lg font-semibold cursor-pointer"
                      style={
                        authTab === 'reset'
                          ? { background: 'var(--nhp-card)', color: 'var(--nhp-accent)' }
                          : { color: 'var(--nhp-muted)' }
                      }
                    >
                      恢复码重置密码
                    </button>
                  </div>

                  {authTab === 'login' && (
                    <form onSubmit={handleLogin} className="nhp-tile rounded-2xl p-4 space-y-3">
                      <label className="block space-y-1">
                        <span className="text-[11px] text-[var(--nhp-muted)]">账号（用户名或邮箱）</span>
                        <input
                          type="text"
                          required
                          autoComplete="username"
                          value={username}
                          onChange={(e) => setUsername(e.target.value)}
                          placeholder="例如：alex 或 you@example.com"
                          className="w-full px-3 py-2 rounded-xl bg-[var(--nhp-card)] border border-[var(--nhp-border)] text-[var(--nhp-text)] outline-none"
                        />
                      </label>
                      <label className="block space-y-1">
                        <span className="text-[11px] text-[var(--nhp-muted)]">密码</span>
                        <input
                          type="password"
                          required
                          autoComplete="current-password"
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder="输入你的密码"
                          className="w-full px-3 py-2 rounded-xl bg-[var(--nhp-card)] border border-[var(--nhp-border)] text-[var(--nhp-text)] outline-none"
                        />
                      </label>
                      <button
                        type="submit"
                        disabled={authBusy}
                        className="w-full py-2.5 rounded-xl font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                        style={{ background: 'var(--nhp-accent)', color: 'var(--nhp-accent-fg)' }}
                      >
                        {authBusy && <Loader2 className="w-4 h-4 animate-spin" />}
                        登录并自动同步三端数据
                      </button>
                    </form>
                  )}

                  {authTab === 'register' && (
                    <form onSubmit={handleRegister} className="nhp-tile rounded-2xl p-4 space-y-3">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <label className="block space-y-1">
                          <span className="text-[11px] text-[var(--nhp-muted)]">账号（用户名或邮箱，3–40 位）</span>
                          <input
                            type="text"
                            required
                            autoComplete="username"
                            value={username}
                            onChange={(e) => setUsername(e.target.value)}
                            placeholder="例如：alex"
                            className="w-full px-3 py-2 rounded-xl bg-[var(--nhp-card)] border border-[var(--nhp-border)] text-[var(--nhp-text)] outline-none"
                          />
                        </label>
                        <label className="block space-y-1">
                          <span className="text-[11px] text-[var(--nhp-muted)]">显示昵称（可选）</span>
                          <input
                            type="text"
                            value={displayName}
                            onChange={(e) => setDisplayName(e.target.value)}
                            placeholder="例如：小明"
                            className="w-full px-3 py-2 rounded-xl bg-[var(--nhp-card)] border border-[var(--nhp-border)] text-[var(--nhp-text)] outline-none"
                          />
                        </label>
                      </div>
                      <label className="block space-y-1">
                        <span className="text-[11px] text-[var(--nhp-muted)]">设置密码（至少 6 位，服务端 PBKDF2 加密存储）</span>
                        <input
                          type="password"
                          required
                          minLength={6}
                          autoComplete="new-password"
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder="设置安全密码"
                          className="w-full px-3 py-2 rounded-xl bg-[var(--nhp-card)] border border-[var(--nhp-border)] text-[var(--nhp-text)] outline-none"
                        />
                      </label>
                      {requireRegisterCode && (
                        <label className="block space-y-1">
                          <span className="text-[11px] text-[var(--nhp-muted)] flex items-center gap-1">
                            <KeyRound className="w-3 h-3 text-[var(--nhp-accent)]" />
                            注册邀请码（必填，向管理员获取或通过好友分享链接自动免填）
                          </span>
                          <input
                            type="text"
                            required
                            value={registerCode}
                            onChange={(e) => setRegisterCode(e.target.value)}
                            placeholder="例如：NHP-XXXX-XXXX"
                            className="w-full px-3 py-2 rounded-xl bg-[var(--nhp-card)] border border-[var(--nhp-border)] font-mono text-[var(--nhp-text)] outline-none"
                          />
                        </label>
                      )}
                      <button
                        type="submit"
                        disabled={authBusy}
                        className="w-full py-2.5 rounded-xl font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                        style={{ background: 'var(--nhp-accent)', color: 'var(--nhp-accent-fg)' }}
                      >
                        {authBusy && <Loader2 className="w-4 h-4 animate-spin" />}
                        注册账号并把当前首页上传至云端
                      </button>
                    </form>
                  )}

                  {authTab === 'reset' && (
                    <form onSubmit={handleResetPassword} className="nhp-tile rounded-2xl p-4 space-y-3">
                      <input
                        type="text"
                        required
                        value={username}
                        onChange={(e) => setUsername(e.target.value)}
                        placeholder="输入你的账号"
                        className="w-full px-3 py-2 rounded-xl bg-[var(--nhp-card)] border border-[var(--nhp-border)] text-[var(--nhp-text)] outline-none"
                      />
                      <input
                        type="text"
                        required
                        value={recoveryInput}
                        onChange={(e) => setRecoveryInput(e.target.value)}
                        placeholder="输入注册时保存的恢复码（如 REC-XXXX-XXXX-XXXX）"
                        className="w-full px-3 py-2 rounded-xl bg-[var(--nhp-card)] border border-[var(--nhp-border)] font-mono text-[var(--nhp-text)] outline-none"
                      />
                      <input
                        type="password"
                        required
                        minLength={6}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="设置新密码（至少 6 位）"
                        className="w-full px-3 py-2 rounded-xl bg-[var(--nhp-card)] border border-[var(--nhp-border)] text-[var(--nhp-text)] outline-none"
                      />
                      <button
                        type="submit"
                        disabled={authBusy}
                        className="w-full py-2.5 rounded-xl font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                        style={{ background: 'var(--nhp-accent)', color: 'var(--nhp-accent-fg)' }}
                      >
                        {authBusy && <Loader2 className="w-4 h-4 animate-spin" />}
                        验证恢复码并重置密码
                      </button>
                    </form>
                  )}
                </div>
              )}
            </>
          ) : (
            /* Advanced Tab: Pluggable Sync Adapters + Board Manager + JSON Backup */
            <>
              <div className="space-y-2.5">
                <div className="font-semibold text-[var(--nhp-text)]">自定义 / 备选同步引擎（未登录账号时生效）</div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {advancedProviders.map((p) => {
                    const active = draft.provider === p.id;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() =>
                          saveDraft({
                            ...draft,
                            provider: p.id,
                            endpoint:
                              p.id === 'cloudflare' && isExt && !draft.endpoint.trim()
                                ? DEFAULT_CLOUD_ORIGIN
                                : draft.endpoint,
                          })
                        }
                        className="nhp-tile rounded-2xl p-2.5 text-left cursor-pointer transition-all"
                        style={active ? { boxShadow: 'inset 0 0 0 2px var(--nhp-accent)' } : undefined}
                      >
                        <div className="font-semibold text-[var(--nhp-text)]">{p.name}</div>
                        <div className="text-[10px] text-[var(--nhp-muted)] mt-0.5">{p.tag}</div>
                      </button>
                    );
                  })}
                </div>

                {draft.provider === 'cloudflare' && (
                  <div className="nhp-tile rounded-2xl p-3 grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      type="url"
                      value={draft.endpoint}
                      onChange={(e) => saveDraft({ ...draft, endpoint: e.target.value })}
                      placeholder={
                        isExt
                          ? DEFAULT_CLOUD_ORIGIN || 'https://your-newhomepage.pages.dev'
                          : '留空自动使用当前域名 /api/sync'
                      }
                      className="px-3 py-2 rounded-xl bg-[var(--nhp-card)] border border-[var(--nhp-border)] text-[var(--nhp-text)] outline-none"
                    />
                    <input
                      type="password"
                      value={draft.token}
                      onChange={(e) => saveDraft({ ...draft, token: e.target.value })}
                      placeholder="旧版同步口令（至少 6 位）"
                      className="px-3 py-2 rounded-xl bg-[var(--nhp-card)] border border-[var(--nhp-border)] text-[var(--nhp-text)] outline-none"
                    />
                  </div>
                )}

                {draft.provider === 'supabase' && (
                  <div className="nhp-tile rounded-2xl p-3 grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      type="url"
                      value={draft.endpoint}
                      onChange={(e) => saveDraft({ ...draft, endpoint: e.target.value })}
                      placeholder="https://xxxx.supabase.co"
                      className="px-3 py-2 rounded-xl bg-[var(--nhp-card)] border border-[var(--nhp-border)] text-[var(--nhp-text)] outline-none"
                    />
                    <input
                      type="password"
                      value={draft.supabaseAnonKey || ''}
                      onChange={(e) => saveDraft({ ...draft, supabaseAnonKey: e.target.value })}
                      placeholder="Supabase Anon Public Key"
                      className="px-3 py-2 rounded-xl bg-[var(--nhp-card)] border border-[var(--nhp-border)] text-[var(--nhp-text)] outline-none"
                    />
                    <input
                      type="password"
                      value={draft.token}
                      onChange={(e) => saveDraft({ ...draft, token: e.target.value })}
                      placeholder="同步口令"
                      className="sm:col-span-2 px-3 py-2 rounded-xl bg-[var(--nhp-card)] border border-[var(--nhp-border)] text-[var(--nhp-text)] outline-none"
                    />
                  </div>
                )}

                {draft.provider === 'webdav' && (
                  <div className="nhp-tile rounded-2xl p-3 grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <input
                      type="url"
                      value={draft.endpoint}
                      onChange={(e) => saveDraft({ ...draft, endpoint: e.target.value })}
                      placeholder="WebDAV 目录 URL"
                      className="px-3 py-2 rounded-xl bg-[var(--nhp-card)] border border-[var(--nhp-border)] text-[var(--nhp-text)] outline-none"
                    />
                    <input
                      type="text"
                      value={draft.webdavUsername || ''}
                      onChange={(e) => saveDraft({ ...draft, webdavUsername: e.target.value })}
                      placeholder="账号"
                      className="px-3 py-2 rounded-xl bg-[var(--nhp-card)] border border-[var(--nhp-border)] text-[var(--nhp-text)] outline-none"
                    />
                    <input
                      type="password"
                      value={draft.token}
                      onChange={(e) => saveDraft({ ...draft, token: e.target.value })}
                      placeholder="应用密码"
                      className="px-3 py-2 rounded-xl bg-[var(--nhp-card)] border border-[var(--nhp-border)] text-[var(--nhp-text)] outline-none"
                    />
                  </div>
                )}

                {draft.provider !== 'none' && draft.provider !== 'account' && (
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={handleTestAdvanced}
                      disabled={testing}
                      className="px-3 py-1.5 rounded-xl nhp-tile font-medium text-[var(--nhp-text)] inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      {testing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                      测试连接
                    </button>
                    <button
                      type="button"
                      onClick={() => void syncNow(false)}
                      className="px-3.5 py-1.5 rounded-xl font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                      style={{ background: 'var(--nhp-accent)', color: 'var(--nhp-accent-fg)' }}
                    >
                      <RefreshCw className="w-3.5 h-3.5" /> 立即同步
                    </button>
                  </div>
                )}

                {testResult && (
                  <div
                    className="rounded-xl p-2.5 text-xs"
                    style={{
                      background: testResult.ok ? 'var(--nhp-success-soft)' : 'var(--nhp-danger-soft)',
                      color: testResult.ok ? 'var(--nhp-success)' : 'var(--nhp-danger)',
                    }}
                  >
                    {testResult.message}
                  </div>
                )}
              </div>

              {/* Board Management */}
              <div className="border-t border-[var(--nhp-border)] pt-4 space-y-2">
                <div className="font-semibold text-[var(--nhp-text)]">看板管理</div>
                <div className="space-y-1.5">
                  {state.boards.map((b) => (
                    <div key={b.id} className="nhp-tile rounded-xl px-3 py-2 flex items-center justify-between gap-2">
                      <input
                        type="text"
                        value={b.name}
                        onChange={(e) => renameBoard(b.id, e.target.value)}
                        className="bg-transparent border-0 outline-none font-medium text-[var(--nhp-text)] flex-1"
                      />
                      <span className="text-[11px] text-[var(--nhp-muted)] tabular-nums">
                        {b.cards.length} 张卡
                      </span>
                      {state.boards.length > 1 && (
                        <button
                          type="button"
                          onClick={() => deleteBoard(b.id)}
                          className="text-[var(--nhp-muted)] hover:text-[var(--nhp-danger)] cursor-pointer"
                          title="删除看板"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              {/* JSON Backup / Restore */}
              <div className="border-t border-[var(--nhp-border)] pt-4 space-y-2.5">
                <div className="font-semibold text-[var(--nhp-text)] flex items-center gap-1.5">
                  <HardDrive className="w-3.5 h-3.5 text-[var(--nhp-accent)]" />
                  全本地备份与迁移（JSON 零锁定）
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleExport}
                    className="px-3 py-2 rounded-xl nhp-tile font-medium text-[var(--nhp-text)] inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" /> 导出完整备份 (.json)
                  </button>
                  <label className="px-3 py-2 rounded-xl nhp-tile font-medium text-[var(--nhp-text)] inline-flex items-center gap-1.5 cursor-pointer">
                    <Upload className="w-3.5 h-3.5" /> 导入 JSON 恢复
                    <input type="file" accept=".json,application/json" onChange={handleImportFile} className="hidden" />
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      if (window.confirm('确定将全部看板和示例卡片重置为初始默认状态吗？')) {
                        resetAllToDefaults();
                        setBackupMsg('已恢复默认工作台');
                      }
                    }}
                    className="px-3 py-2 rounded-xl font-medium inline-flex items-center gap-1.5 cursor-pointer ml-auto"
                    style={{ color: 'var(--nhp-danger)' }}
                  >
                    <RotateCcw className="w-3.5 h-3.5" /> 恢复默认
                  </button>
                </div>
                {backupMsg && <div className="text-[11px] text-[var(--nhp-accent)]">{backupMsg}</div>}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
