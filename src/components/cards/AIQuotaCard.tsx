import React, { useState } from 'react';
import {
  AlertCircle,
  KeyRound,
  Pin,
  PinOff,
  Plus,
  RefreshCw,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';
import { AI_PROVIDER_PRESETS, fetchProviderBalance } from '../../services/aiBalanceService';
import { loadAIQuotaSecrets, removeAIQuotaSecret, saveAIQuotaSecret } from '../../services/storage';
import { useApp } from '../../store/AppContext';
import type { AIQuotaItem, AIQuotaProviderType } from '../../types';

function formatMoney(val: number | null | undefined, currency: string): string {
  if (val === null || val === undefined || Number.isNaN(val)) return '未查询';
  if (currency === '%') return `${Math.round(val)}%`;
  if (currency === 'CNY') return `¥${Number(val).toFixed(2)}`;
  if (currency === 'USD') return `$${Number(val).toFixed(2)}`;
  return `${Number(val).toFixed(2)} ${currency}`;
}

export const AIQuotaCard: React.FC = () => {
  const { state, authSession, syncConfig, updateData } = useApp();
  const quotas = state.data.aiQuotas || [];
  const [secrets, setSecrets] = useState<Record<string, string>>(() => loadAIQuotaSecrets());
  const [loadingIds, setLoadingIds] = useState<Record<string, boolean>>({});
  const [adding, setAdding] = useState(false);
  const [editingKeyId, setEditingKeyId] = useState<string | null>(null);
  const [keyDraft, setKeyDraft] = useState('');

  // New provider form state
  const [providerType, setProviderType] = useState<AIQuotaProviderType>('deepseek');
  const [name, setName] = useState('DeepSeek API');
  const [baseUrl, setBaseUrl] = useState('');
  const [userId, setUserId] = useState('');
  const [apiKeyInput, setApiKeyInput] = useState('');
  const [resetCycle, setResetCycle] = useState('每 5 小时滚动重置');
  const [manualPct, setManualPct] = useState(100);

  const cloudOriginHint = authSession?.endpoint || syncConfig.endpoint;

  const refreshOne = async (item: AIQuotaItem, overrideKey?: string) => {
    if (item.providerType === 'manual') return;
    const key = (overrideKey ?? secrets[item.id] ?? '').trim();
    if (!key) {
      setEditingKeyId(item.id);
      setKeyDraft('');
      return;
    }

    setLoadingIds((prev) => ({ ...prev, [item.id]: true }));
    try {
      const res = await fetchProviderBalance(item, key, cloudOriginHint);
      updateData('aiQuotas', (prev) =>
        (prev || []).map((q) =>
          q.id === item.id
            ? {
                ...q,
                balance: res.balance,
                used: res.used ?? q.used ?? null,
                total: res.total ?? q.total ?? null,
                currency: res.currency || q.currency,
                status: 'ok',
                errorMsg: undefined,
                lastCheckedAt: Date.now(),
              }
            : q
        )
      );
    } catch (err) {
      updateData('aiQuotas', (prev) =>
        (prev || []).map((q) =>
          q.id === item.id
            ? {
                ...q,
                status: 'error',
                errorMsg: err instanceof Error ? err.message : '查询失败',
                lastCheckedAt: Date.now(),
              }
            : q
        )
      );
    } finally {
      setLoadingIds((prev) => ({ ...prev, [item.id]: false }));
    }
  };

  const refreshAll = async () => {
    const queryable = quotas.filter((q) => q.providerType !== 'manual' && secrets[q.id]);
    await Promise.all(queryable.map((q) => refreshOne(q)));
  };

  const selectPreset = (type: AIQuotaProviderType) => {
    const preset = AI_PROVIDER_PRESETS.find((p) => p.type === type) || AI_PROVIDER_PRESETS[0];
    setProviderType(type);
    setName(preset.defaultName);
    setBaseUrl('');
    setUserId('');
    setApiKeyInput('');
  };

  const handleAddProvider = async (e: React.FormEvent) => {
    e.preventDefault();
    const preset = AI_PROVIDER_PRESETS.find((p) => p.type === providerType) || AI_PROVIDER_PRESETS[0];
    const id = `aiq-${Date.now()}`;
    const newItem: AIQuotaItem = {
      id,
      name: name.trim() || preset.defaultName,
      providerType,
      baseUrl: preset.needsBaseUrl ? baseUrl.trim() : undefined,
      userId: preset.needsBaseUrl && userId.trim() ? userId.trim() : undefined,
      currency: preset.defaultCurrency,
      balance: providerType === 'manual' ? manualPct : null,
      used: providerType === 'manual' ? 100 - manualPct : null,
      total: providerType === 'manual' ? 100 : null,
      resetCycle: providerType === 'manual' ? resetCycle.trim() || '自定义周期' : undefined,
      status: providerType === 'manual' ? 'ok' : 'idle',
      pinnedToIsland: quotas.length === 0,
    };

    if (preset.needsKey && apiKeyInput.trim()) {
      saveAIQuotaSecret(id, apiKeyInput.trim());
      setSecrets(loadAIQuotaSecrets());
    }

    updateData('aiQuotas', (prev) => [...(prev || []), newItem]);
    setAdding(false);

    if (preset.needsKey && apiKeyInput.trim()) {
      await refreshOne(newItem, apiKeyInput.trim());
    }
  };

  const handleSaveKey = async (item: AIQuotaItem) => {
    saveAIQuotaSecret(item.id, keyDraft.trim());
    setSecrets(loadAIQuotaSecrets());
    setEditingKeyId(null);
    if (keyDraft.trim()) {
      await refreshOne(item, keyDraft.trim());
    }
  };

  const handleDelete = (id: string) => {
    removeAIQuotaSecret(id);
    setSecrets(loadAIQuotaSecrets());
    updateData('aiQuotas', (prev) => (prev || []).filter((q) => q.id !== id));
  };

  const toggleIslandPin = (id: string) => {
    updateData('aiQuotas', (prev) =>
      (prev || []).map((q) => ({
        ...q,
        pinnedToIsland: q.id === id ? !q.pinnedToIsland : false,
      }))
    );
  };

  const adjustManualBalance = (id: string, delta: number) => {
    updateData('aiQuotas', (prev) =>
      (prev || []).map((q) => {
        if (q.id !== id) return q;
        const cur = typeof q.balance === 'number' ? q.balance : 100;
        const next = Math.max(0, Math.min(100, cur + delta));
        return { ...q, balance: next, used: 100 - next, total: 100, status: 'ok' };
      })
    );
  };

  const anyLoading = Object.values(loadingIds).some(Boolean);
  const activePreset = AI_PROVIDER_PRESETS.find((p) => p.type === providerType) || AI_PROVIDER_PRESETS[0];

  return (
    <div className="flex flex-col h-full gap-2.5 min-h-0">
      {/* Toolbar */}
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] text-[var(--nhp-muted)]">
          API Key 仅存本机浏览器，不上传云端
        </span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => void refreshAll()}
            disabled={anyLoading}
            className="px-2 py-1 rounded-lg nhp-tile text-[11px] text-[var(--nhp-text)] inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
            title="刷新所有已配置 Key 的服务商余额"
          >
            <RefreshCw className={`w-3 h-3 ${anyLoading ? 'animate-spin' : ''}`} />
            刷新
          </button>
          <button
            type="button"
            onClick={() => setAdding((v) => !v)}
            className="px-2.5 py-1 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
            style={{ background: 'var(--nhp-accent)', color: 'var(--nhp-accent-fg)' }}
          >
            {adding ? <X className="w-3 h-3" /> : <Plus className="w-3 h-3" />}
            {adding ? '取消' : '添加'}
          </button>
        </div>
      </div>

      {/* Add Provider Form */}
      {adding && (
        <form onSubmit={handleAddProvider} className="nhp-tile rounded-2xl p-3 space-y-2.5 text-xs">
          <div className="flex flex-wrap gap-1">
            {AI_PROVIDER_PRESETS.map((p) => (
              <button
                key={p.type}
                type="button"
                onClick={() => selectPreset(p.type)}
                className="px-2 py-1 rounded-lg text-[11px] font-medium cursor-pointer"
                style={
                  providerType === p.type
                    ? { background: 'var(--nhp-accent)', color: 'var(--nhp-accent-fg)' }
                    : { background: 'var(--nhp-card)', color: 'var(--nhp-muted)' }
                }
              >
                {p.label}
              </button>
            ))}
          </div>
          <div className="text-[11px] text-[var(--nhp-muted)]">{activePreset.hint}</div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="显示名称"
              className="px-2.5 py-1.5 rounded-lg bg-[var(--nhp-card)] border border-[var(--nhp-border)] text-[var(--nhp-text)] outline-none"
            />
            {activePreset.needsKey ? (
              <input
                type="password"
                value={apiKeyInput}
                onChange={(e) => setApiKeyInput(e.target.value)}
                placeholder="API Key (sk-... 仅存本机)"
                className="px-2.5 py-1.5 rounded-lg bg-[var(--nhp-card)] border border-[var(--nhp-border)] text-[var(--nhp-text)] outline-none"
              />
            ) : (
              <input
                type="text"
                value={resetCycle}
                onChange={(e) => setResetCycle(e.target.value)}
                placeholder="重置说明（如 每 5 小时重置）"
                className="px-2.5 py-1.5 rounded-lg bg-[var(--nhp-card)] border border-[var(--nhp-border)] text-[var(--nhp-text)] outline-none"
              />
            )}
          </div>

          {activePreset.needsBaseUrl && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <input
                type="url"
                value={baseUrl}
                onChange={(e) => setBaseUrl(e.target.value)}
                placeholder="中转站域名 https://api.xxx.com"
                className="sm:col-span-2 px-2.5 py-1.5 rounded-lg bg-[var(--nhp-card)] border border-[var(--nhp-border)] text-[var(--nhp-text)] outline-none"
              />
              <input
                type="text"
                value={userId}
                onChange={(e) => setUserId(e.target.value)}
                placeholder="New-Api-User (可选)"
                className="px-2.5 py-1.5 rounded-lg bg-[var(--nhp-card)] border border-[var(--nhp-border)] text-[var(--nhp-text)] outline-none"
              />
            </div>
          )}

          {providerType === 'manual' && (
            <label className="flex items-center gap-2 text-[11px] text-[var(--nhp-muted)]">
              <span>当前剩余额度：</span>
              <input
                type="range"
                min={0}
                max={100}
                step={5}
                value={manualPct}
                onChange={(e) => setManualPct(Number(e.target.value))}
                className="nhp-range flex-1 cursor-pointer"
              />
              <span className="font-semibold text-[var(--nhp-text)] tabular-nums w-9 text-right">
                {manualPct}%
              </span>
            </label>
          )}

          <div className="flex justify-end">
            <button
              type="submit"
              className="px-3.5 py-1.5 rounded-xl text-xs font-semibold cursor-pointer"
              style={{ background: 'var(--nhp-accent)', color: 'var(--nhp-accent-fg)' }}
            >
              保存并监控
            </button>
          </div>
        </form>
      )}

      {/* Provider List */}
      <div className="flex-1 min-h-0 overflow-y-auto nhp-scroll space-y-2 pr-0.5">
        {quotas.length === 0 ? (
          <div className="h-full min-h-[120px] flex items-center justify-center text-xs text-[var(--nhp-muted)] text-center">
            点击右上角「添加」，监控 DeepSeek / OpenRouter / Kimi / New API 余额或订阅额度。
          </div>
        ) : (
          quotas.map((item) => {
            const hasKey = Boolean(secrets[item.id]);
            const isManual = item.providerType === 'manual';
            const isLoading = Boolean(loadingIds[item.id]);
            const pct =
              item.currency === '%'
                ? Math.max(0, Math.min(100, Number(item.balance ?? 0)))
                : item.total && item.total > 0 && typeof item.balance === 'number'
                  ? Math.max(0, Math.min(100, Math.round((item.balance / item.total) * 100)))
                  : null;

            return (
              <div key={item.id} className="nhp-tile rounded-2xl p-2.5 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-semibold text-[var(--nhp-text)] truncate">
                        {item.name}
                      </span>
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-[var(--nhp-card)] text-[var(--nhp-muted)] uppercase">
                        {item.providerType}
                      </span>
                    </div>
                    {item.resetCycle && (
                      <div className="text-[10px] text-[var(--nhp-muted)] mt-0.5">
                        {item.resetCycle}
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <span
                      className="text-sm font-bold tabular-nums mr-1"
                      style={{
                        color:
                          item.status === 'error'
                            ? 'var(--nhp-danger)'
                            : pct !== null && pct <= 15
                              ? 'var(--nhp-danger)'
                              : 'var(--nhp-accent)',
                      }}
                    >
                      {formatMoney(item.balance, item.currency)}
                    </span>

                    <button
                      type="button"
                      onClick={() => toggleIslandPin(item.id)}
                      title={item.pinnedToIsland ? '取消钉在灵动岛' : '钉在顶部灵动岛收起态'}
                      className="w-6 h-6 rounded-lg inline-flex items-center justify-center hover:bg-[var(--nhp-card)] cursor-pointer"
                      style={{
                        color: item.pinnedToIsland ? 'var(--nhp-accent)' : 'var(--nhp-muted)',
                      }}
                    >
                      {item.pinnedToIsland ? (
                        <PinOff className="w-3.5 h-3.5" />
                      ) : (
                        <Pin className="w-3.5 h-3.5" />
                      )}
                    </button>

                    {!isManual && (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingKeyId(editingKeyId === item.id ? null : item.id);
                            setKeyDraft(secrets[item.id] || '');
                          }}
                          title={hasKey ? '修改本机 API Key' : '配置本机 API Key'}
                          className="w-6 h-6 rounded-lg inline-flex items-center justify-center hover:bg-[var(--nhp-card)] cursor-pointer"
                          style={{ color: hasKey ? 'var(--nhp-success)' : 'var(--nhp-muted)' }}
                        >
                          <KeyRound className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void refreshOne(item)}
                          disabled={isLoading}
                          title="刷新余额"
                          className="w-6 h-6 rounded-lg inline-flex items-center justify-center text-[var(--nhp-muted)] hover:text-[var(--nhp-text)] hover:bg-[var(--nhp-card)] cursor-pointer"
                        >
                          <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
                        </button>
                      </>
                    )}

                    <button
                      type="button"
                      onClick={() => handleDelete(item.id)}
                      title="删除服务商"
                      className="w-6 h-6 rounded-lg inline-flex items-center justify-center text-[var(--nhp-muted)] hover:text-[var(--nhp-danger)] hover:bg-[var(--nhp-card)] cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Progress Bar when total or % is available */}
                {pct !== null && (
                  <div className="space-y-1">
                    <div className="h-1.5 rounded-full bg-[var(--nhp-card)] overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all"
                        style={{
                          width: `${pct}%`,
                          background: pct <= 15 ? 'var(--nhp-danger)' : 'var(--nhp-accent)',
                        }}
                      />
                    </div>
                    {isManual && (
                      <div className="flex items-center justify-between text-[10px]">
                        <span className="text-[var(--nhp-muted)]">快捷微调剩余额度</span>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => adjustManualBalance(item.id, -10)}
                            className="px-1.5 py-0.5 rounded bg-[var(--nhp-card)] text-[var(--nhp-text)] cursor-pointer"
                          >
                            -10%
                          </button>
                          <button
                            type="button"
                            onClick={() => adjustManualBalance(item.id, 10)}
                            className="px-1.5 py-0.5 rounded bg-[var(--nhp-card)] text-[var(--nhp-text)] cursor-pointer"
                          >
                            +10%
                          </button>
                          <button
                            type="button"
                            onClick={() => adjustManualBalance(item.id, 100)}
                            className="px-1.5 py-0.5 rounded bg-[var(--nhp-card)] text-[var(--nhp-accent)] inline-flex items-center gap-0.5 cursor-pointer"
                          >
                            <RotateCcw className="w-2.5 h-2.5" /> 满额
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* Inline Key Config Drawer */}
                {editingKeyId === item.id && (
                  <div className="flex items-center gap-1.5 pt-1">
                    <input
                      autoFocus
                      type="password"
                      value={keyDraft}
                      onChange={(e) => setKeyDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          void handleSaveKey(item);
                        }
                      }}
                      placeholder="粘贴此服务商的 API Key（仅存本机）…"
                      className="flex-1 min-w-0 px-2.5 py-1 rounded-lg bg-[var(--nhp-card)] border border-[var(--nhp-accent)] text-xs text-[var(--nhp-text)] outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => void handleSaveKey(item)}
                      className="px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer shrink-0"
                      style={{ background: 'var(--nhp-accent)', color: 'var(--nhp-accent-fg)' }}
                    >
                      保存查余额
                    </button>
                  </div>
                )}

                {/* Status / Error hint */}
                {item.status === 'error' && item.errorMsg && (
                  <div className="flex items-center gap-1 text-[10px]" style={{ color: 'var(--nhp-danger)' }}>
                    <AlertCircle className="w-3 h-3 shrink-0" />
                    <span className="truncate">{item.errorMsg}</span>
                  </div>
                )}
                {!isManual && !hasKey && editingKeyId !== item.id && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingKeyId(item.id);
                      setKeyDraft('');
                    }}
                    className="text-[10px] underline cursor-pointer text-[var(--nhp-muted)] hover:text-[var(--nhp-accent)]"
                  >
                    点击配置本机 API Key 后自动查询实时余额
                  </button>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
