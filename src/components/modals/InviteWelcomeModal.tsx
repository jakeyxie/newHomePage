import React, { useState } from 'react';
import { Check, Copy, Gift, Loader2, ShieldCheck, Sparkles, UserPlus, X } from 'lucide-react';
import { registerAccount } from '../../services/authService';
import { useApp } from '../../store/AppContext';
import type { ShareTemplatePayload } from '../../types';
import { Logo } from '../Logo';

interface InviteWelcomeModalProps {
  template: ShareTemplatePayload | null;
  inviteCode?: string;
  onDismiss: () => void;
}

export const InviteWelcomeModal: React.FC<InviteWelcomeModalProps> = ({
  template,
  inviteCode,
  onDismiss,
}) => {
  const { applySharedTemplate } = useApp();
  const [createAccount, setCreateAccount] = useState(true);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [applying, setApplying] = useState(false);
  const [error, setError] = useState('');
  const [recoveryCode, setRecoveryCode] = useState('');
  const [copied, setCopied] = useState(false);

  if (!template) return null;

  const totalCards = template.boards.reduce((acc, b) => acc + b.cards.length, 0);

  const handleApply = async (e: React.FormEvent) => {
    e.preventDefault();
    setApplying(true);
    setError('');
    try {
      if (createAccount) {
        const { session, recoveryCode: rec } = await registerAccount({
          username,
          password,
          inviteCode,
        });
        await applySharedTemplate(template, session);
        setRecoveryCode(rec);
      } else {
        await applySharedTemplate(template);
        onDismiss();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : '初始化失败');
    } finally {
      setApplying(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-md p-4">
      <div className="nhp-modal w-full max-w-md rounded-3xl overflow-hidden">
        <div className="px-6 pt-6 pb-4 text-center relative">
          <button
            type="button"
            onClick={onDismiss}
            className="absolute top-4 right-4 w-7 h-7 rounded-full nhp-tile inline-flex items-center justify-center text-[var(--nhp-muted)] cursor-pointer"
            title="关闭"
          >
            <X className="w-4 h-4" />
          </button>

          <div className="flex justify-center mb-3">
            <Logo size={46} showWordmark={false} />
          </div>
          <div
            className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold mb-2"
            style={{ background: 'var(--nhp-accent-soft)', color: 'var(--nhp-accent)' }}
          >
            <Gift className="w-3 h-3" /> 来自「{template.fromName}」的专属邀请
          </div>
          <h3 className="text-lg font-bold text-[var(--nhp-text)]">欢迎使用 newHomePage</h3>
          <p className="text-xs text-[var(--nhp-muted)] mt-1.5 leading-relaxed">
            {template.welcomeNote}
          </p>
        </div>

        {recoveryCode ? (
          <div className="px-6 pb-6 space-y-4 text-xs">
            <div
              className="rounded-2xl p-3.5 space-y-2 border"
              style={{ background: 'var(--nhp-accent-soft)', borderColor: 'var(--nhp-accent)' }}
            >
              <div className="font-bold text-[var(--nhp-text)]">
                🎉 账号已创建！请截图或复制保存你的安全恢复码
              </div>
              <div className="flex items-center gap-2">
                <code className="flex-1 px-2.5 py-2 rounded-xl bg-[var(--nhp-card)] font-mono font-bold text-xs text-[var(--nhp-text)]">
                  {recoveryCode}
                </code>
                <button
                  type="button"
                  onClick={async () => {
                    await navigator.clipboard.writeText(recoveryCode).catch(() => {});
                    setCopied(true);
                    window.setTimeout(() => setCopied(false), 1500);
                  }}
                  className="px-3 py-2 rounded-xl font-semibold inline-flex items-center gap-1 cursor-pointer shrink-0"
                  style={{ background: 'var(--nhp-accent)', color: 'var(--nhp-accent-fg)' }}
                >
                  {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  {copied ? '已存' : '复制'}
                </button>
              </div>
            </div>
            <button
              type="button"
              onClick={onDismiss}
              className="w-full py-3 rounded-2xl text-sm font-bold cursor-pointer"
              style={{ background: 'var(--nhp-accent)', color: 'var(--nhp-accent-fg)' }}
            >
              开始使用我的 newHomePage
            </button>
          </div>
        ) : (
          <form onSubmit={handleApply} className="px-6 pb-6 space-y-4 text-xs">
            <div className="nhp-tile rounded-2xl p-3 flex items-center justify-around text-center">
              <div>
                <div className="text-base font-bold text-[var(--nhp-text)] tabular-nums">
                  {template.boards.length}
                </div>
                <div className="text-[11px] text-[var(--nhp-muted)]">精选看板</div>
              </div>
              <div className="w-px h-7 bg-[var(--nhp-border-strong)]" />
              <div>
                <div className="text-base font-bold text-[var(--nhp-text)] tabular-nums">
                  {totalCards}
                </div>
                <div className="text-[11px] text-[var(--nhp-muted)]">实用小卡片</div>
              </div>
              <div className="w-px h-7 bg-[var(--nhp-border-strong)]" />
              <div>
                <div className="text-base font-bold" style={{ color: 'var(--nhp-accent)' }}>
                  免费
                </div>
                <div className="text-[11px] text-[var(--nhp-muted)]">手机电脑同步</div>
              </div>
            </div>

            <div className="nhp-tile rounded-2xl p-3.5 space-y-2.5">
              <label className="flex items-center justify-between cursor-pointer">
                <span className="font-semibold text-[var(--nhp-text)] flex items-center gap-1.5">
                  <UserPlus className="w-3.5 h-3.5 text-[var(--nhp-accent)]" />
                  顺手注册个人账号（手机/电脑自动同步）
                </span>
                <input
                  type="checkbox"
                  checked={createAccount}
                  onChange={(e) => setCreateAccount(e.target.checked)}
                  className="accent-[var(--nhp-accent)]"
                />
              </label>

              {createAccount && (
                <div className="space-y-2 pt-1">
                  <input
                    type="text"
                    required
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="给自己起个账号（字母/数字/邮箱，3–40 位）"
                    className="w-full px-3 py-2 rounded-xl bg-[var(--nhp-card)] border border-[var(--nhp-border)] text-[var(--nhp-text)] outline-none"
                  />
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="设置登录密码（至少 6 位）"
                    className="w-full px-3 py-2 rounded-xl bg-[var(--nhp-card)] border border-[var(--nhp-border)] text-[var(--nhp-text)] outline-none"
                  />
                  <div className="text-[11px] text-[var(--nhp-muted)] flex items-start gap-1.5 leading-snug">
                    <ShieldCheck className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[var(--nhp-success)]" />
                    <span>通过好友专属邀请链接已自动免填注册邀请码；你的云端数据完全独立加密存储，与分享者互不可见。</span>
                  </div>
                </div>
              )}
            </div>

            {error && (
              <div
                className="rounded-xl p-2.5 text-xs"
                style={{ background: 'var(--nhp-danger-soft)', color: 'var(--nhp-danger)' }}
              >
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={applying}
              className="w-full py-3 rounded-2xl text-sm font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
              style={{ background: 'var(--nhp-accent)', color: 'var(--nhp-accent-fg)' }}
            >
              {applying ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
              {applying ? '正在初始化你的专属首页…' : '立即启用我的 newHomePage'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
};
