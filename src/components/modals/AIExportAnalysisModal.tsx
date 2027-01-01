import React, { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Check,
  Copy,
  Download,
  FileJson,
  FileText,
  Loader2,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  buildAIAnalysisMarkdown,
  buildStructuredExportJson,
  rangeLabelText,
  runInAppAIAnalysis,
  type AIExportOptions,
  type ExportRangeKey,
} from '../../services/aiReportExport';
import { useApp } from '../../store/AppContext';

interface AIExportAnalysisModalProps {
  open: boolean;
  onClose: () => void;
}

const RANGES: ExportRangeKey[] = ['7d', '30d', '90d', 'all'];

export const AIExportAnalysisModal: React.FC<AIExportAnalysisModalProps> = ({ open, onClose }) => {
  const { state, todayIso, aiConfig, updateData } = useApp();
  const [opts, setOpts] = useState<AIExportOptions>({
    range: '30d',
    includeDiet: true,
    includeHydration: true,
    includeFocus: true,
    includeHabits: true,
    includeTodos: true,
    includeSubscriptions: true,
    redactPrivateTitles: false,
  });

  const [copied, setCopied] = useState(false);
  const [aiBusy, setAiBusy] = useState(false);
  const [aiError, setAiError] = useState('');
  const [latestReport, setLatestReport] = useState('');

  const markdown = useMemo(
    () => (open ? buildAIAnalysisMarkdown(state, opts, todayIso) : ''),
    [open, state, opts, todayIso]
  );

  if (!open) return null;

  const savedReports = state.data.meals?.aiReports || [];

  const triggerDownload = (content: string, filename: string, mime: string) => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCopyPrompt = async () => {
    await navigator.clipboard.writeText(markdown).catch(() => {});
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  const handleDownloadMd = () => {
    triggerDownload(
      markdown,
      `newHomePage-AI分析包-${opts.range}-${todayIso}.md`,
      'text/markdown; charset=utf-8'
    );
  };

  const handleDownloadJson = () => {
    const jsonObj = buildStructuredExportJson(state, opts, todayIso);
    triggerDownload(
      JSON.stringify(jsonObj, null, 2),
      `newHomePage-数据总览-${opts.range}-${todayIso}.json`,
      'application/json; charset=utf-8'
    );
  };

  const handleRunInAppAI = async () => {
    setAiBusy(true);
    setAiError('');
    try {
      const content = await runInAppAIAnalysis(aiConfig, markdown);
      setLatestReport(content);
      updateData('meals', (prev) => ({
        ...prev,
        aiReports: [
          {
            id: `rep-${Date.now()}`,
            createdAt: Date.now(),
            rangeLabel: rangeLabelText(opts.range),
            content,
          },
          ...(prev.aiReports || []),
        ].slice(0, 15),
      }));
    } catch (err) {
      setAiError(err instanceof Error ? err.message : '生成 AI 分析失败');
    } finally {
      setAiBusy(false);
    }
  };

  const toggleFlag = (key: keyof Omit<AIExportOptions, 'range'>) => {
    setOpts((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const modules: Array<{ key: keyof Omit<AIExportOptions, 'range'>; label: string }> = [
    { key: 'includeDiet', label: '长期饮食与蛋白营养' },
    { key: 'includeHydration', label: '每日饮水记录' },
    { key: 'includeFocus', label: '专注时长统计' },
    { key: 'includeHabits', label: '每周习惯打卡' },
    { key: 'includeTodos', label: '待办完成节奏' },
    { key: 'includeSubscriptions', label: '固定订阅消费' },
  ];

  return createPortal(
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/50 backdrop-blur-sm p-3 sm:p-5"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="nhp-modal w-full max-w-3xl max-h-[90vh] rounded-3xl flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--nhp-border)]">
          <div>
            <h3 className="text-base font-bold text-[var(--nhp-text)] flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[var(--nhp-accent)]" />
              导出总体数据给 AI 深度分析
            </h3>
            <p className="text-xs text-[var(--nhp-muted)] mt-0.5">
              打包你的长期饮食、饮水、专注、习惯、待办与消费数据——一键复制粘进 ChatGPT / Claude / DeepSeek / 豆包，或站内直连生成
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

        <div className="flex-1 overflow-y-auto nhp-scroll p-5 space-y-4 text-xs">
          {/* Range & Module Selection */}
          <div className="nhp-tile rounded-2xl p-3.5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold text-[var(--nhp-text)]">统计时间范围</span>
              <div className="inline-flex items-center gap-1 bg-[var(--nhp-card)] p-1 rounded-xl">
                {RANGES.map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setOpts((p) => ({ ...p, range: r }))}
                    className="px-2.5 py-1 rounded-lg font-semibold cursor-pointer"
                    style={
                      opts.range === r
                        ? { background: 'var(--nhp-accent)', color: 'var(--nhp-accent-fg)' }
                        : { color: 'var(--nhp-muted)' }
                    }
                  >
                    {rangeLabelText(r)}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {modules.map((m) => {
                const on = opts[m.key];
                return (
                  <button
                    key={m.key}
                    type="button"
                    onClick={() => toggleFlag(m.key)}
                    className="px-2.5 py-1.5 rounded-xl font-medium cursor-pointer transition-colors"
                    style={
                      on
                        ? { background: 'var(--nhp-accent-soft)', color: 'var(--nhp-accent)' }
                        : { background: 'var(--nhp-card)', color: 'var(--nhp-muted)' }
                    }
                  >
                    {on ? '✓ ' : '+ '}
                    {m.label}
                  </button>
                );
              })}
            </div>

            <label className="inline-flex items-center gap-1.5 text-[11px] text-[var(--nhp-muted)] cursor-pointer">
              <input
                type="checkbox"
                checked={opts.redactPrivateTitles}
                onChange={() => toggleFlag('redactPrivateTitles')}
                className="accent-[var(--nhp-accent)]"
              />
              <ShieldCheck className="w-3.5 h-3.5 text-[var(--nhp-success)]" />
              <span>隐私脱敏模式（导出待办/订阅时隐藏具体事项与平台名称，仅导出数量与金额统计）</span>
            </label>
          </div>

          {/* Primary Action Buttons */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
            <button
              type="button"
              onClick={() => void handleCopyPrompt()}
              className="py-2.5 px-3 rounded-xl font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              style={{ background: 'var(--nhp-accent)', color: 'var(--nhp-accent-fg)' }}
            >
              {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
              {copied ? '已复制 Prompt！' : '复制 AI 分析 Prompt'}
            </button>

            <button
              type="button"
              onClick={handleDownloadMd}
              className="py-2.5 px-3 rounded-xl nhp-tile font-semibold text-[var(--nhp-text)] inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <FileText className="w-4 h-4 text-[var(--nhp-accent)]" />
              下载 Markdown
            </button>

            <button
              type="button"
              onClick={handleDownloadJson}
              className="py-2.5 px-3 rounded-xl nhp-tile font-semibold text-[var(--nhp-text)] inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <FileJson className="w-4 h-4 text-[var(--nhp-accent)]" />
              下载 JSON 总数据
            </button>

            <button
              type="button"
              onClick={() => void handleRunInAppAI()}
              disabled={aiBusy}
              className="py-2.5 px-3 rounded-xl nhp-tile font-semibold text-[var(--nhp-text)] inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              {aiBusy ? (
                <Loader2 className="w-4 h-4 animate-spin text-[var(--nhp-accent)]" />
              ) : (
                <Sparkles className="w-4 h-4 text-[var(--nhp-accent)]" />
              )}
              {aiBusy ? 'AI 分析中…' : '站内 AI 直接分析'}
            </button>
          </div>

          {aiError && (
            <div
              className="rounded-xl p-3 text-xs"
              style={{ background: 'var(--nhp-danger-soft)', color: 'var(--nhp-danger)' }}
            >
              {aiError}
            </div>
          )}

          {/* In-App Generated Report */}
          {latestReport && (
            <div className="nhp-tile rounded-2xl p-4 space-y-2 border border-[var(--nhp-accent)]/40">
              <div className="flex items-center justify-between">
                <span className="font-bold text-[var(--nhp-accent)] flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5" /> AI 综合分析报告（已自动归档到云端）
                </span>
                <button
                  type="button"
                  onClick={() =>
                    triggerDownload(
                      latestReport,
                      `newHomePage-AI深度分析报告-${todayIso}.md`,
                      'text/markdown; charset=utf-8'
                    )
                  }
                  className="inline-flex items-center gap-1 text-[11px] text-[var(--nhp-muted)] hover:text-[var(--nhp-text)] cursor-pointer"
                >
                  <Download className="w-3 h-3" /> 保存报告
                </button>
              </div>
              <pre className="whitespace-pre-wrap font-sans text-xs leading-relaxed text-[var(--nhp-text)] max-h-64 overflow-y-auto nhp-scroll">
                {latestReport}
              </pre>
            </div>
          )}

          {/* Prompt Preview */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[11px] text-[var(--nhp-muted)]">
              <span>即将导出给 AI 的数据包预览（{markdown.length} 字符）</span>
              <span>直接粘到任意 AI 对话框即可获得定制建议</span>
            </div>
            <pre className="nhp-tile rounded-2xl p-3.5 whitespace-pre-wrap font-mono text-[11px] leading-relaxed text-[var(--nhp-text)] max-h-56 overflow-y-auto nhp-scroll">
              {markdown}
            </pre>
          </div>

          {/* Saved Historical AI Reports */}
          {savedReports.length > 0 && (
            <div className="space-y-2">
              <div className="font-bold text-[var(--nhp-text)]">
                历史 AI 分析归档（{savedReports.length}）
              </div>
              <div className="space-y-1.5 max-h-44 overflow-y-auto nhp-scroll">
                {savedReports.map((rep) => (
                  <div
                    key={rep.id}
                    className="nhp-tile rounded-xl px-3 py-2 flex items-center justify-between gap-2"
                  >
                    <button
                      type="button"
                      onClick={() => setLatestReport(rep.content)}
                      className="flex-1 min-w-0 text-left cursor-pointer"
                    >
                      <div className="font-semibold text-[var(--nhp-text)]">
                        {rep.rangeLabel} · {new Date(rep.createdAt).toLocaleString('zh-CN')}
                      </div>
                      <div className="text-[11px] text-[var(--nhp-muted)] truncate">
                        {rep.content.slice(0, 80)}
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        updateData('meals', (prev) => ({
                          ...prev,
                          aiReports: (prev.aiReports || []).filter((x) => x.id !== rep.id),
                        }))
                      }
                      className="p-1 text-[var(--nhp-muted)] hover:text-[var(--nhp-danger)] cursor-pointer"
                      title="删除归档"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
};
