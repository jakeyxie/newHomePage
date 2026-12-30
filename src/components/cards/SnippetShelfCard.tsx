import React, { useMemo, useState } from 'react';
import {
  Check,
  ClipboardCopy,
  ClipboardPaste,
  Pin,
  PinOff,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import { useApp } from '../../store/AppContext';
import type { SnippetItem } from '../../types';

function detectTag(content: string): string {
  const s = content.trim();
  if (/^https?:\/\//i.test(s)) return '链接';
  if (/^#[0-9a-f]{3,8}$/i.test(s)) return '色值';
  if (/(npm |git |curl |ssh |docker |SELECT |const |function |=>|\{\s*")/.test(s)) return '代码';
  return '文本';
}

export const SnippetShelfCard: React.FC = () => {
  const { state, updateData } = useApp();
  const snippets = state.data.snippets || [];
  const [draft, setDraft] = useState('');
  const [label, setLabel] = useState('');
  const [search, setSearch] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [pasteMsg, setPasteMsg] = useState('');

  const sorted = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...snippets]
      .filter(
        (s) =>
          !q ||
          s.content.toLowerCase().includes(q) ||
          (s.label || '').toLowerCase().includes(q)
      )
      .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.createdAt - a.createdAt);
  }, [snippets, search]);

  const addSnippet = (content: string, customLabel?: string) => {
    const cleaned = content.trim();
    if (!cleaned) return;
    const item: SnippetItem = {
      id: `snip-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      content: cleaned,
      label: (customLabel || '').trim() || undefined,
      pinned: false,
      createdAt: Date.now(),
      copiedCount: 0,
    };
    updateData('snippets', (prev) => [item, ...(prev || [])].slice(0, 50));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.trim()) return;
    addSnippet(draft, label);
    setDraft('');
    setLabel('');
  };

  const handlePasteFromClipboard = async () => {
    setPasteMsg('');
    try {
      if (!navigator.clipboard?.readText) {
        setPasteMsg('当前浏览器不支持一键读取剪贴板，请直接粘贴到输入框');
        return;
      }
      const text = await navigator.clipboard.readText();
      if (!text.trim()) {
        setPasteMsg('剪贴板里没有文本内容');
        return;
      }
      // Avoid exact duplicate at very top
      if (snippets[0]?.content === text.trim()) {
        setPasteMsg('该内容已在顶部暂存');
        return;
      }
      addSnippet(text);
      setPasteMsg('已存入剪贴板内容 ✓');
      window.setTimeout(() => setPasteMsg(''), 1800);
    } catch {
      setPasteMsg('浏览器拦截了剪贴板读取权限，可 Ctrl+V 粘贴到下方存入');
    }
  };

  const handleCopy = async (item: SnippetItem) => {
    try {
      await navigator.clipboard.writeText(item.content);
      setCopiedId(item.id);
      updateData('snippets', (prev) =>
        (prev || []).map((s) =>
          s.id === item.id ? { ...s, copiedCount: (s.copiedCount || 0) + 1 } : s
        )
      );
      window.setTimeout(() => setCopiedId((cur) => (cur === item.id ? null : cur)), 1500);
    } catch {
      setPasteMsg('复制失败，请手动选中复制');
    }
  };

  const togglePin = (id: string) => {
    updateData('snippets', (prev) =>
      (prev || []).map((s) => (s.id === id ? { ...s, pinned: !s.pinned } : s))
    );
  };

  const removeItem = (id: string) => {
    updateData('snippets', (prev) => (prev || []).filter((s) => s.id !== id));
  };

  const clearUnpinned = () => {
    updateData('snippets', (prev) => (prev || []).filter((s) => s.pinned));
  };

  const unpinnedCount = snippets.filter((s) => !s.pinned).length;

  return (
    <div className="flex flex-col h-full gap-2.5 min-h-0">
      {/* Top Quick Bar: Paste from Clipboard + Clear Unpinned */}
      <div className="flex items-center justify-between gap-1.5">
        <button
          type="button"
          onClick={() => void handlePasteFromClipboard()}
          className="px-2.5 py-1.5 rounded-xl text-[11px] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          style={{ background: 'var(--nhp-accent-soft)', color: 'var(--nhp-accent)' }}
          title="读取系统剪贴板文本并三端同步"
        >
          <ClipboardPaste className="w-3.5 h-3.5" />
          从剪贴板存入
        </button>

        <div className="flex items-center gap-1.5">
          {unpinnedCount > 0 && (
            <button
              type="button"
              onClick={clearUnpinned}
              className="text-[11px] text-[var(--nhp-muted)] hover:text-[var(--nhp-danger)] cursor-pointer"
              title="清理所有未置顶的临时片段"
            >
              清未置顶 ({unpinnedCount})
            </button>
          )}
        </div>
      </div>

      {/* Quick Add Input */}
      <form onSubmit={handleSubmit} className="flex items-center gap-1.5">
        <input
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="粘贴常用指令、链接、回复模板… 回车暂存"
          className="flex-1 min-w-0 px-2.5 py-1.5 rounded-xl nhp-tile text-xs text-[var(--nhp-text)] placeholder:text-[var(--nhp-muted)] outline-none"
        />
        <input
          type="text"
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          placeholder="标签"
          className="hidden sm:block w-16 px-2 py-1.5 rounded-xl nhp-tile text-xs text-[var(--nhp-text)] placeholder:text-[var(--nhp-muted)] outline-none"
        />
        <button
          type="submit"
          disabled={!draft.trim()}
          className="w-8 h-8 rounded-xl inline-flex items-center justify-center shrink-0 cursor-pointer disabled:opacity-40"
          style={{ background: 'var(--nhp-accent)', color: 'var(--nhp-accent-fg)' }}
          title="存入暂存条"
        >
          <Plus className="w-4 h-4" />
        </button>
      </form>

      {pasteMsg && (
        <div className="text-[11px] text-[var(--nhp-accent)] px-1">{pasteMsg}</div>
      )}

      {/* Search filter when > 4 items */}
      {snippets.length > 4 && (
        <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-xl nhp-tile">
          <Search className="w-3 h-3 text-[var(--nhp-muted)] shrink-0" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="筛选暂存内容…"
            className="flex-1 bg-transparent border-0 outline-none text-[11px] text-[var(--nhp-text)] placeholder:text-[var(--nhp-muted)]"
          />
        </div>
      )}

      {/* Snippets List */}
      <div className="flex-1 min-h-0 overflow-y-auto nhp-scroll space-y-1.5 pr-0.5">
        {sorted.length === 0 ? (
          <div className="h-full min-h-[100px] flex flex-col items-center justify-center text-center text-xs text-[var(--nhp-muted)] px-3">
            暂无暂存片段，粘贴常用指令或文案，电脑与 iPhone/iPad 随时一键复制。
          </div>
        ) : (
          sorted.map((item) => {
            const tag = item.label || detectTag(item.content);
            const isCopied = copiedId === item.id;
            return (
              <div
                key={item.id}
                className="nhp-tile rounded-xl px-2.5 py-2 flex items-start justify-between gap-2 group/snip"
              >
                <button
                  type="button"
                  onClick={() => void handleCopy(item)}
                  className="flex-1 min-w-0 text-left cursor-pointer"
                  title="点击一键复制"
                >
                  <div className="flex items-center gap-1.5 mb-0.5">
                    {item.pinned && (
                      <Pin className="w-2.5 h-2.5 shrink-0" style={{ color: 'var(--nhp-accent)' }} />
                    )}
                    <span className="text-[10px] font-semibold px-1.5 py-0.2 rounded bg-[var(--nhp-card)] text-[var(--nhp-muted)]">
                      {tag}
                    </span>
                    {isCopied && (
                      <span className="text-[10px] font-semibold text-[var(--nhp-success)]">
                        已复制 ✓
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-[var(--nhp-text)] line-clamp-2 break-all leading-snug font-mono">
                    {item.content}
                  </div>
                </button>

                <div className="flex items-center gap-0.5 shrink-0 pt-0.5">
                  <button
                    type="button"
                    onClick={() => void handleCopy(item)}
                    title="复制"
                    className="w-6 h-6 rounded-lg inline-flex items-center justify-center text-[var(--nhp-muted)] hover:text-[var(--nhp-accent)] hover:bg-[var(--nhp-card)] cursor-pointer"
                  >
                    {isCopied ? (
                      <Check className="w-3.5 h-3.5 text-[var(--nhp-success)]" />
                    ) : (
                      <ClipboardCopy className="w-3.5 h-3.5" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => togglePin(item.id)}
                    title={item.pinned ? '取消置顶' : '置顶到顶部与灵动岛'}
                    className="w-6 h-6 rounded-lg inline-flex items-center justify-center text-[var(--nhp-muted)] hover:text-[var(--nhp-accent)] hover:bg-[var(--nhp-card)] cursor-pointer"
                  >
                    {item.pinned ? (
                      <PinOff className="w-3.5 h-3.5 text-[var(--nhp-accent)]" />
                    ) : (
                      <Pin className="w-3.5 h-3.5" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => removeItem(item.id)}
                    title="删除"
                    className="w-6 h-6 rounded-lg inline-flex items-center justify-center text-[var(--nhp-muted)] hover:text-[var(--nhp-danger)] hover:bg-[var(--nhp-card)] cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
