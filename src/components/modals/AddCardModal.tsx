import React, { useState } from 'react';
import { Check, Loader2, Plus, Sparkles, Upload, Wand2, X } from 'lucide-react';
import { generateAICard, SAMPLE_AI_CARDS } from '../../services/aiCardGenerator';
import { useApp } from '../../store/AppContext';
import type { CardSize, CustomAICardDefinition } from '../../types';
import { CARD_CATALOG } from '../cards/CardRegistry';

interface AddCardModalProps {
  open: boolean;
  onClose: () => void;
}

type ModalTab = 'catalog' | 'ai' | 'import';

export const AddCardModal: React.FC<AddCardModalProps> = ({ open, onClose }) => {
  const { state, activeBoard, addCard, aiConfig, updateAIConfig } = useApp();
  const [tab, setTab] = useState<ModalTab>('catalog');
  const [targetBoardId, setTargetBoardId] = useState(activeBoard.id);

  // BYOK AI Builder state
  const [prompt, setPrompt] = useState('');
  const [cardSize, setCardSize] = useState<CardSize>('sm');
  const [generating, setGenerating] = useState(false);
  const [aiError, setAiError] = useState('');
  const [generated, setGenerated] = useState<CustomAICardDefinition | null>(null);
  const [showKeyForm, setShowKeyForm] = useState(!aiConfig.apiKey);

  // JSON Import state
  const [jsonText, setJsonText] = useState('');
  const [importMsg, setImportMsg] = useState('');

  if (!open) return null;

  const targetBoard = state.boards.find((b) => b.id === targetBoardId) || activeBoard;
  const existingTypes = new Set(targetBoard.cards.map((c) => c.type));

  const installCustomCard = (def: CustomAICardDefinition, size: CardSize = 'sm') => {
    addCard(
      {
        id: `ai-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        type: 'custom-ai',
        size,
        title: def.title,
        custom: def,
      },
      targetBoard.id
    );
    onClose();
  };

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!prompt.trim()) return;
    setGenerating(true);
    setAiError('');
    setGenerated(null);
    try {
      const def = await generateAICard(aiConfig, prompt.trim());
      setGenerated(def);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : '生成失败');
    } finally {
      setGenerating(false);
    }
  };

  const handleImportJson = () => {
    try {
      const parsed = JSON.parse(jsonText.trim()) as {
        size?: CardSize;
        custom?: CustomAICardDefinition;
        title?: string;
        html?: string;
        css?: string;
        js?: string;
        description?: string;
      };
      const def: CustomAICardDefinition | null = parsed.custom
        ? parsed.custom
        : parsed.title && parsed.html
          ? {
              title: parsed.title,
              description: parsed.description || '导入的自定义卡片',
              html: parsed.html,
              css: parsed.css || '',
              js: parsed.js || '',
            }
          : null;

      if (!def) {
        setImportMsg('JSON 缺少卡片定义字段（title / html）');
        return;
      }
      installCustomCard(def, parsed.size || 'sm');
    } catch {
      setImportMsg('JSON 格式解析失败');
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => setJsonText(String(reader.result || ''));
    reader.readAsText(file);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 backdrop-blur-sm p-3 sm:p-5"
      onClick={onClose}
    >
      <div
        className="nhp-modal w-full max-w-2xl max-h-[86vh] rounded-3xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--nhp-border)]">
          <div>
            <h3 className="text-base font-bold text-[var(--nhp-text)]">个性化你的首页</h3>
            <p className="text-xs text-[var(--nhp-muted)] mt-0.5">
              挑选内置效率组件，或用 AI 一句话生成专属交互卡片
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

        {/* Tabs + Target Board Selector */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 border-b border-[var(--nhp-border)]">
          <div className="flex items-center gap-1 nhp-tile p-1 rounded-xl text-xs">
            <button
              type="button"
              onClick={() => setTab('catalog')}
              className="px-3 py-1.5 rounded-lg font-medium cursor-pointer"
              style={
                tab === 'catalog'
                  ? { background: 'var(--nhp-card)', color: 'var(--nhp-accent)' }
                  : { color: 'var(--nhp-muted)' }
              }
            >
              官方卡片库 ({CARD_CATALOG.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('ai')}
              className="px-3 py-1.5 rounded-lg font-medium inline-flex items-center gap-1 cursor-pointer"
              style={
                tab === 'ai'
                  ? { background: 'var(--nhp-card)', color: 'var(--nhp-accent)' }
                  : { color: 'var(--nhp-muted)' }
              }
            >
              <Sparkles className="w-3.5 h-3.5" /> AI 卡片工坊
            </button>
            <button
              type="button"
              onClick={() => setTab('import')}
              className="px-3 py-1.5 rounded-lg font-medium inline-flex items-center gap-1 cursor-pointer"
              style={
                tab === 'import'
                  ? { background: 'var(--nhp-card)', color: 'var(--nhp-accent)' }
                  : { color: 'var(--nhp-muted)' }
              }
            >
              <Upload className="w-3.5 h-3.5" /> 导入 JSON
            </button>
          </div>

          <label className="flex items-center gap-1.5 text-xs text-[var(--nhp-muted)]">
            <span>添加到</span>
            <select
              value={targetBoard.id}
              onChange={(e) => setTargetBoardId(e.target.value)}
              className="px-2.5 py-1 rounded-lg nhp-tile text-[var(--nhp-text)] font-medium outline-none cursor-pointer"
            >
              {state.boards.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </label>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto nhp-scroll p-5">
          {tab === 'catalog' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {CARD_CATALOG.map((meta) => {
                const alreadyInBoard = existingTypes.has(meta.type);
                return (
                  <div
                    key={meta.type}
                    className="nhp-tile rounded-2xl p-3 flex items-start justify-between gap-3"
                  >
                    <div className="flex items-start gap-2.5 min-w-0">
                      <div
                        className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0 mt-0.5"
                        style={{ background: 'var(--nhp-accent-soft)', color: 'var(--nhp-accent)' }}
                      >
                        {meta.icon}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-semibold text-[var(--nhp-text)]">
                            {meta.title}
                          </span>
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-[var(--nhp-card)] text-[var(--nhp-muted)]">
                            {meta.category}
                          </span>
                        </div>
                        <p className="text-[11px] text-[var(--nhp-muted)] mt-1 leading-snug">
                          {meta.description}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        addCard(
                          {
                            id: `c-${meta.type}-${Date.now()}`,
                            type: meta.type,
                            size: meta.defaultSize,
                          },
                          targetBoard.id
                        );
                        onClose();
                      }}
                      className="px-2.5 py-1.5 rounded-xl text-[11px] font-semibold inline-flex items-center gap-1 shrink-0 cursor-pointer"
                      style={
                        alreadyInBoard
                          ? { background: 'var(--nhp-card)', color: 'var(--nhp-muted)' }
                          : { background: 'var(--nhp-accent)', color: 'var(--nhp-accent-fg)' }
                      }
                    >
                      {alreadyInBoard ? <Check className="w-3 h-3" /> : <Plus className="w-3 h-3" />}
                      {alreadyInBoard ? '再加一张' : '添加'}
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          {tab === 'ai' && (
            <div className="space-y-4">
              {/* Ready-to-use Sample Custom Cards */}
              <div>
                <div className="text-xs font-semibold text-[var(--nhp-text)] mb-2">
                  即装即用示例卡片（免 API Key，装完即可体验沙箱热加载与换肤联动）
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {SAMPLE_AI_CARDS.map((sample) => (
                    <div key={sample.title} className="nhp-tile rounded-xl p-3 flex flex-col justify-between gap-2">
                      <div>
                        <div className="text-xs font-semibold text-[var(--nhp-text)]">{sample.title}</div>
                        <div className="text-[11px] text-[var(--nhp-muted)] mt-0.5">{sample.description}</div>
                      </div>
                      <button
                        type="button"
                        onClick={() => installCustomCard(sample, 'sm')}
                        className="w-full py-1.5 rounded-lg text-[11px] font-semibold cursor-pointer"
                        style={{ background: 'var(--nhp-accent-soft)', color: 'var(--nhp-accent)' }}
                      >
                        + 装到看板
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <div className="border-t border-[var(--nhp-border)] pt-4 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="text-xs font-semibold text-[var(--nhp-text)] flex items-center gap-1.5">
                    <Wand2 className="w-3.5 h-3.5 text-[var(--nhp-accent)]" />
                    BYOK · 一句话生成你的专属卡片
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowKeyForm((v) => !v)}
                    className="text-[11px] underline cursor-pointer text-[var(--nhp-muted)] hover:text-[var(--nhp-text)]"
                  >
                    {showKeyForm ? '收起 API 配置' : '配置模型 API Key'}
                  </button>
                </div>

                {showKeyForm && (
                  <div className="nhp-tile rounded-2xl p-3 grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                    <label className="space-y-1">
                      <span className="text-[11px] text-[var(--nhp-muted)]">API Base URL</span>
                      <input
                        type="text"
                        value={aiConfig.baseUrl}
                        onChange={(e) => updateAIConfig({ ...aiConfig, baseUrl: e.target.value })}
                        placeholder="https://api.deepseek.com/v1"
                        className="w-full px-2.5 py-1.5 rounded-lg bg-[var(--nhp-card)] border border-[var(--nhp-border)] text-[var(--nhp-text)] outline-none"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-[11px] text-[var(--nhp-muted)]">模型名称</span>
                      <input
                        type="text"
                        value={aiConfig.model}
                        onChange={(e) => updateAIConfig({ ...aiConfig, model: e.target.value })}
                        placeholder="deepseek-chat / gpt-4o-mini"
                        className="w-full px-2.5 py-1.5 rounded-lg bg-[var(--nhp-card)] border border-[var(--nhp-border)] text-[var(--nhp-text)] outline-none"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-[11px] text-[var(--nhp-muted)]">API Key（仅存本地）</span>
                      <input
                        type="password"
                        value={aiConfig.apiKey}
                        onChange={(e) => updateAIConfig({ ...aiConfig, apiKey: e.target.value })}
                        placeholder="sk-..."
                        className="w-full px-2.5 py-1.5 rounded-lg bg-[var(--nhp-card)] border border-[var(--nhp-border)] text-[var(--nhp-text)] outline-none"
                      />
                    </label>
                  </div>
                )}

                <form onSubmit={handleGenerate} className="space-y-2.5">
                  <textarea
                    value={prompt}
                    onChange={(e) => setPrompt(e.target.value)}
                    placeholder="描述你想要的卡片，例如：做一个「本周阅读进度条」卡片，可以输入书名、总页数和已读页数，实时算百分比并持久保存…"
                    className="w-full h-24 resize-none rounded-2xl nhp-tile p-3 text-xs text-[var(--nhp-text)] placeholder:text-[var(--nhp-muted)] outline-none"
                  />
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-xs">
                      <span className="text-[var(--nhp-muted)]">默认尺寸：</span>
                      {(['sm', 'wide', 'large'] as CardSize[]).map((sz) => (
                        <button
                          key={sz}
                          type="button"
                          onClick={() => setCardSize(sz)}
                          className="px-2 py-1 rounded-lg text-[11px] font-medium cursor-pointer"
                          style={
                            cardSize === sz
                              ? { background: 'var(--nhp-accent-soft)', color: 'var(--nhp-accent)' }
                              : { background: 'var(--nhp-tile)', color: 'var(--nhp-muted)' }
                          }
                        >
                          {sz === 'sm' ? '小 (4列)' : sz === 'wide' ? '宽 (6列)' : '大宽 (8列)'}
                        </button>
                      ))}
                    </div>

                    <button
                      type="submit"
                      disabled={generating || !prompt.trim()}
                      className="px-4 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                      style={{ background: 'var(--nhp-accent)', color: 'var(--nhp-accent-fg)' }}
                    >
                      {generating ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin" /> 沙箱生成中…
                        </>
                      ) : (
                        <>
                          <Sparkles className="w-3.5 h-3.5" /> 生成卡片
                        </>
                      )}
                    </button>
                  </div>
                </form>

                {aiError && (
                  <div
                    className="rounded-xl p-3 text-xs"
                    style={{ background: 'var(--nhp-danger-soft)', color: 'var(--nhp-danger)' }}
                  >
                    {aiError}
                  </div>
                )}

                {generated && (
                  <div className="nhp-tile rounded-2xl p-3.5 flex items-center justify-between gap-3">
                    <div>
                      <div className="text-xs font-bold text-[var(--nhp-text)]">
                        已生成：{generated.title}
                      </div>
                      <div className="text-[11px] text-[var(--nhp-muted)] mt-0.5">
                        {generated.description}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => installCustomCard(generated, cardSize)}
                      className="px-3.5 py-2 rounded-xl text-xs font-semibold cursor-pointer shrink-0"
                      style={{ background: 'var(--nhp-accent)', color: 'var(--nhp-accent-fg)' }}
                    >
                      + 添加到看板
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}

          {tab === 'import' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs text-[var(--nhp-muted)]">
                  上传或粘贴导出的 `.nhp-card.json` 卡片文件
                </span>
                <label className="px-3 py-1.5 rounded-xl nhp-tile text-xs font-medium text-[var(--nhp-text)] cursor-pointer">
                  选择 JSON 文件
                  <input type="file" accept=".json,application/json" onChange={handleFileUpload} className="hidden" />
                </label>
              </div>
              <textarea
                value={jsonText}
                onChange={(e) => setJsonText(e.target.value)}
                placeholder='{"schema":"newhomepage-card/v1","custom":{"title":"...","html":"..."}}'
                className="w-full h-44 resize-none rounded-2xl nhp-tile p-3 font-mono text-xs text-[var(--nhp-text)] outline-none"
              />
              {importMsg && (
                <div className="text-xs" style={{ color: 'var(--nhp-danger)' }}>
                  {importMsg}
                </div>
              )}
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={handleImportJson}
                  disabled={!jsonText.trim()}
                  className="px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer disabled:opacity-50"
                  style={{ background: 'var(--nhp-accent)', color: 'var(--nhp-accent-fg)' }}
                >
                  解析并添加到看板
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
