import React, { useState } from 'react';
import { Check, Copy, Eye, Pencil, Plus, Trash2 } from 'lucide-react';
import { useApp } from '../../store/AppContext';

function renderSimpleMarkdown(md: string): React.ReactNode {
  const lines = md.split('\n');
  return lines.map((line, idx) => {
    if (line.startsWith('# ')) {
      return (
        <div key={idx} className="text-sm font-bold text-[var(--nhp-text)] mb-1">
          {line.slice(2)}
        </div>
      );
    }
    if (line.startsWith('- ') || line.startsWith('* ')) {
      return (
        <div key={idx} className="flex items-start gap-1.5 text-xs text-[var(--nhp-text)] mb-1">
          <span style={{ color: 'var(--nhp-accent)' }}>•</span>
          <span>{formatInline(line.slice(2))}</span>
        </div>
      );
    }
    if (!line.trim()) return <div key={idx} className="h-1.5" />;
    return (
      <p key={idx} className="text-xs text-[var(--nhp-text)] leading-relaxed mb-1">
        {formatInline(line)}
      </p>
    );
  });
}

function formatInline(text: string): React.ReactNode {
  // Handle **bold** and `code` cleanly without dangerouslySetInnerHTML
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return parts.map((part, i) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return (
        <strong key={i} className="font-semibold">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('`') && part.endsWith('`')) {
      return (
        <code
          key={i}
          className="px-1 py-0.5 rounded bg-[var(--nhp-card)] font-mono text-[11px]"
          style={{ color: 'var(--nhp-accent)' }}
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return <React.Fragment key={i}>{part}</React.Fragment>;
  });
}

export const NotesCard: React.FC = () => {
  const { state, updateData } = useApp();
  const notes = state.data.notes;
  const [selectedId, setSelectedId] = useState(notes[0]?.id || '');
  const [preview, setPreview] = useState(false);
  const [copied, setCopied] = useState(false);

  const activeNote = notes.find((n) => n.id === selectedId) || notes[0];

  const addNote = () => {
    const id = `note-${Date.now()}`;
    updateData('notes', (prev) => [
      { id, title: `便签 ${prev.length + 1}`, content: '', updatedAt: Date.now() },
      ...prev,
    ]);
    setSelectedId(id);
    setPreview(false);
  };

  const updateActive = (patch: { title?: string; content?: string }) => {
    if (!activeNote) return;
    updateData('notes', (prev) =>
      prev.map((n) => (n.id === activeNote.id ? { ...n, ...patch, updatedAt: Date.now() } : n))
    );
  };

  const deleteActive = () => {
    if (!activeNote || notes.length <= 1) return;
    const remaining = notes.filter((n) => n.id !== activeNote.id);
    updateData('notes', remaining);
    setSelectedId(remaining[0]?.id || '');
  };

  const copyContent = async () => {
    if (!activeNote?.content) return;
    await navigator.clipboard.writeText(activeNote.content).catch(() => {});
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1400);
  };

  return (
    <div className="flex flex-col h-full gap-2">
      {/* Note Selector Pills */}
      <div className="flex items-center justify-between gap-1.5">
        <div className="flex items-center gap-1 overflow-x-auto nhp-scroll">
          {notes.map((n) => {
            const active = n.id === activeNote?.id;
            return (
              <button
                key={n.id}
                type="button"
                onClick={() => setSelectedId(n.id)}
                className="px-2 py-1 rounded-lg text-[11px] font-medium whitespace-nowrap cursor-pointer"
                style={
                  active
                    ? { background: 'var(--nhp-accent-soft)', color: 'var(--nhp-accent)' }
                    : { color: 'var(--nhp-muted)' }
                }
              >
                {n.title || '未命名'}
              </button>
            );
          })}
          <button
            type="button"
            onClick={addNote}
            className="w-6 h-6 rounded-lg nhp-tile inline-flex items-center justify-center text-[var(--nhp-muted)] hover:text-[var(--nhp-text)] cursor-pointer shrink-0"
            title="新建便签"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => setPreview((v) => !v)}
            title={preview ? '切换编辑' : 'Markdown 预览'}
            className="w-6 h-6 rounded-lg nhp-tile inline-flex items-center justify-center text-[var(--nhp-text)] cursor-pointer"
          >
            {preview ? <Pencil className="w-3 h-3" /> : <Eye className="w-3.5 h-3.5" />}
          </button>
          <button
            type="button"
            onClick={copyContent}
            title="复制内容"
            className="w-6 h-6 rounded-lg nhp-tile inline-flex items-center justify-center text-[var(--nhp-text)] cursor-pointer"
          >
            {copied ? <Check className="w-3 h-3 text-[var(--nhp-success)]" /> : <Copy className="w-3 h-3" />}
          </button>
          {notes.length > 1 && (
            <button
              type="button"
              onClick={deleteActive}
              title="删除当前便签"
              className="w-6 h-6 rounded-lg inline-flex items-center justify-center text-[var(--nhp-muted)] hover:text-[var(--nhp-danger)] cursor-pointer"
            >
              <Trash2 className="w-3 h-3" />
            </button>
          )}
        </div>
      </div>

      {activeNote && (
        <>
          <input
            type="text"
            value={activeNote.title}
            onChange={(e) => updateActive({ title: e.target.value })}
            placeholder="便签标题…"
            className="text-xs font-semibold bg-transparent border-0 outline-none text-[var(--nhp-text)] px-1"
          />
          {preview ? (
            <div className="flex-1 nhp-tile rounded-xl p-3 overflow-y-auto nhp-scroll max-h-[168px]">
              {renderSimpleMarkdown(activeNote.content || '（空便签）')}
            </div>
          ) : (
            <textarea
              value={activeNote.content}
              onChange={(e) => updateActive({ content: e.target.value })}
              placeholder="支持 Markdown（# 标题、- 列表、**加粗**、`代码`），实时同步到 iPhone/iPad…"
              className="flex-1 min-h-[140px] resize-none rounded-xl nhp-tile p-2.5 text-xs leading-relaxed text-[var(--nhp-text)] placeholder:text-[var(--nhp-muted)] outline-none nhp-scroll"
            />
          )}
        </>
      )}
    </div>
  );
};
