import React, { useState } from 'react';
import { Check, Copy, Gift, Loader2, ShieldCheck, Sparkles, X } from 'lucide-react';
import {
  buildSanitizedTemplate,
  publishShareTemplate,
  resolveShareOrigin,
} from '../../services/shareService';
import { useApp } from '../../store/AppContext';

interface ShareFriendModalProps {
  open: boolean;
  onClose: () => void;
}

export const ShareFriendModal: React.FC<ShareFriendModalProps> = ({ open, onClose }) => {
  const { state, authSession, syncConfig } = useApp();
  const [fromName, setFromName] = useState(() => authSession?.user.displayName || '好友');
  const [welcomeNote, setWelcomeNote] = useState(
    '送你我搭好的 newHomePage 效率首页！里面有番茄钟白噪音、年度专注热力图、订阅雷达和洗白机，点开就能直接用 ✨'
  );
  const [includeShortcuts, setIncludeShortcuts] = useState(true);
  const [includeCustomCards, setIncludeCustomCards] = useState(true);

  const [loading, setLoading] = useState(false);
  const [inviteUrl, setInviteUrl] = useState('');
  const [error, setError] = useState('');
  const [copiedMode, setCopiedMode] = useState<'link' | 'wechat' | null>(null);

  if (!open) return null;

  const origin = resolveShareOrigin(authSession?.endpoint || syncConfig.endpoint);

  const handleGenerate = async () => {
    setLoading(true);
    setError('');
    try {
      const template = buildSanitizedTemplate(state, {
        fromName,
        welcomeNote,
        includeShortcuts,
        includeCustomCards,
      });
      const res = await publishShareTemplate(template, origin, authSession?.token);
      setInviteUrl(res.inviteUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : '生成分享链接失败');
    } finally {
      setLoading(false);
    }
  };

  const wechatCopyText = inviteUrl
    ? `送你一个超好用的浏览器首页「newHomePage」🎁\n` +
      `点开链接直接启用我配好的同款主题和效率卡片（含白噪音番茄钟、年度专注统计、订阅雷达等）：\n` +
      `${inviteUrl}\n\n` +
      `✨ 3 步零门槛上手：\n` +
      `1. 点开链接 → 顺手注册一个自己的账号密码，一键启用（你的数据独立加密存储，咱俩互不可见）\n` +
      `2. iPhone / iPad 用 Safari 点底部「分享 → 添加到主屏幕」，秒变全屏独立 App\n` +
      `3. 电脑和手机登录同一个账号即可自动实时同步！`
    : '';

  const copyToClipboard = async (text: string, mode: 'link' | 'wechat') => {
    await navigator.clipboard.writeText(text).catch(() => {});
    setCopiedMode(mode);
    window.setTimeout(() => setCopiedMode(null), 1800);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 backdrop-blur-sm p-3 sm:p-5"
      onClick={onClose}
    >
      <div
        className="nhp-modal w-full max-w-lg max-h-[88vh] rounded-3xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--nhp-border)]">
          <div className="flex items-center gap-2.5">
            <span
              className="w-8 h-8 rounded-xl flex items-center justify-center"
              style={{ background: 'var(--nhp-accent-soft)', color: 'var(--nhp-accent)' }}
            >
              <Gift className="w-4 h-4" />
            </span>
            <div>
              <h3 className="text-base font-bold text-[var(--nhp-text)]">分享给好友（10 秒即用）</h3>
              <p className="text-xs text-[var(--nhp-muted)]">
                把你的主题皮肤与卡片布局打包成专属邀请链接，对方零配置开箱
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full nhp-tile inline-flex items-center justify-center text-[var(--nhp-muted)] hover:text-[var(--nhp-text)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto nhp-scroll p-5 space-y-4 text-xs">
          {/* Privacy Reassurance Banner */}
          <div
            className="rounded-2xl p-3 flex items-start gap-2.5"
            style={{ background: 'var(--nhp-success-soft)', color: 'var(--nhp-success)' }}
          >
            <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" />
            <div className="leading-relaxed">
              <strong>隐私自动脱敏保护</strong>：分享链接<strong>绝不包含</strong>你的待办、在等谁、私人便签、订阅账单、专注历史、API Key 或同步口令；好友启用后会自动获得<strong>独立云空间</strong>，双方数据 100% 隔离。
            </div>
          </div>

          <div className="space-y-3">
            <label className="block space-y-1">
              <span className="text-[11px] font-medium text-[var(--nhp-muted)]">你的署名（展示在好友欢迎卡上）</span>
              <input
                type="text"
                value={fromName}
                onChange={(e) => setFromName(e.target.value)}
                placeholder="例如：小明"
                className="w-full px-3 py-2 rounded-xl nhp-tile text-[var(--nhp-text)] outline-none"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-[11px] font-medium text-[var(--nhp-muted)]">给好友留一句欢迎寄语</span>
              <textarea
                value={welcomeNote}
                onChange={(e) => setWelcomeNote(e.target.value)}
                rows={3}
                className="w-full resize-none px-3 py-2 rounded-xl nhp-tile text-[var(--nhp-text)] outline-none leading-relaxed"
              />
            </label>

            <div className="nhp-tile rounded-2xl p-3 space-y-2">
              <div className="text-[11px] font-semibold text-[var(--nhp-text)]">模板包含内容</div>
              <label className="flex items-center gap-2 text-[var(--nhp-text)] cursor-pointer">
                <input type="checkbox" checked readOnly className="accent-[var(--nhp-accent)]" />
                <span>当前主题皮肤、壁纸与所有看板的卡片排布（必含）</span>
              </label>
              <label className="flex items-center gap-2 text-[var(--nhp-text)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeShortcuts}
                  onChange={(e) => setIncludeShortcuts(e.target.checked)}
                  className="accent-[var(--nhp-accent)]"
                />
                <span>附带我的「云端快捷网址」精选分组（{state.data.shortcuts.length} 个站点）</span>
              </label>
              <label className="flex items-center gap-2 text-[var(--nhp-text)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeCustomCards}
                  onChange={(e) => setIncludeCustomCards(e.target.checked)}
                  className="accent-[var(--nhp-accent)]"
                />
                <span>附带我创建的 AI 自定义卡片（仅卡片代码，清空个人数据）</span>
              </label>
            </div>
          </div>

          {error && (
            <div
              className="rounded-xl p-2.5 text-xs"
              style={{ background: 'var(--nhp-danger-soft)', color: 'var(--nhp-danger)' }}
            >
              {error}
            </div>
          )}

          {inviteUrl ? (
            <div className="nhp-tile rounded-2xl p-3.5 space-y-3 border border-[var(--nhp-border-strong)]">
              <div className="text-[11px] font-semibold text-[var(--nhp-accent)] flex items-center gap-1">
                <Sparkles className="w-3.5 h-3.5" /> 专属邀请链接已生成（有效期 180 天）
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  readOnly
                  value={inviteUrl}
                  className="flex-1 px-2.5 py-2 rounded-xl bg-[var(--nhp-card)] border border-[var(--nhp-border)] font-mono text-[11px] text-[var(--nhp-text)] outline-none"
                />
                <button
                  type="button"
                  onClick={() => void copyToClipboard(inviteUrl, 'link')}
                  className="px-3 py-2 rounded-xl bg-[var(--nhp-card)] text-[var(--nhp-text)] font-medium inline-flex items-center gap-1 cursor-pointer shrink-0"
                >
                  {copiedMode === 'link' ? <Check className="w-3.5 h-3.5 text-[var(--nhp-success)]" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedMode === 'link' ? '已复制' : '复制链接'}
                </button>
              </div>
              <button
                type="button"
                onClick={() => void copyToClipboard(wechatCopyText, 'wechat')}
                className="w-full py-2.5 rounded-xl font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                style={{ background: 'var(--nhp-accent)', color: 'var(--nhp-accent-fg)' }}
              >
                {copiedMode === 'wechat' ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                {copiedMode === 'wechat' ? '已复制微信邀请文案，直接粘贴发给她吧！' : '一键复制微信邀请文案（含 3 步上手说明）'}
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={handleGenerate}
              disabled={loading}
              className="w-full py-2.5 rounded-xl font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
              style={{ background: 'var(--nhp-accent)', color: 'var(--nhp-accent-fg)' }}
            >
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Gift className="w-4 h-4" />}
              {loading ? '正在生成脱敏分享链接…' : '生成好友专属邀请链接'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
