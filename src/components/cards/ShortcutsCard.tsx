import React, { useMemo, useState } from 'react';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { useApp } from '../../store/AppContext';

export const ShortcutsCard: React.FC = () => {
  const { state, updateData } = useApp();
  const [activeGroup, setActiveGroup] = useState<string>('全部');
  const [editing, setEditing] = useState(false);
  const [adding, setAdding] = useState(false);
  const [title, setTitle] = useState('');
  const [url, setUrl] = useState('');
  const [group, setGroup] = useState('常用');

  const shortcuts = state.data.shortcuts;

  const groups = useMemo(() => {
    const set = new Set<string>(['全部']);
    shortcuts.forEach((s) => set.add(s.group || '常用'));
    return Array.from(set);
  }, [shortcuts]);

  const visible = useMemo(
    () => (activeGroup === '全部' ? shortcuts : shortcuts.filter((s) => s.group === activeGroup)),
    [shortcuts, activeGroup]
  );

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const t = title.trim();
    const rawUrl = url.trim();
    if (!t || !rawUrl) return;
    const normalizedUrl = /^https?:\/\//i.test(rawUrl) ? rawUrl : `https://${rawUrl}`;
    const badge = t.slice(0, 2).toUpperCase();
    updateData('shortcuts', (prev) => [
      ...prev,
      {
        id: `sc-${Date.now()}`,
        title: t,
        url: normalizedUrl,
        group: group.trim() || '常用',
        badge,
      },
    ]);
    setTitle('');
    setUrl('');
    setAdding(false);
  };

  const removeItem = (id: string) => {
    updateData('shortcuts', (prev) => prev.filter((s) => s.id !== id));
  };

  return (
    <div className="flex flex-col h-full gap-2.5">
      {/* Group Tabs + Add/Edit */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1 overflow-x-auto nhp-scroll">
          {groups.map((g) => {
            const active = g === activeGroup;
            return (
              <button
                key={g}
                type="button"
                onClick={() => setActiveGroup(g)}
                className="px-2.5 py-1 rounded-lg text-[11px] font-medium whitespace-nowrap cursor-pointer transition-colors"
                style={
                  active
                    ? { background: 'var(--nhp-accent-soft)', color: 'var(--nhp-accent)' }
                    : { color: 'var(--nhp-muted)' }
                }
              >
                {g}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => setAdding((v) => !v)}
            className="w-6 h-6 rounded-lg nhp-tile inline-flex items-center justify-center text-[var(--nhp-text)] cursor-pointer"
            title="新增云端快捷网址"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setEditing((v) => !v)}
            className="w-6 h-6 rounded-lg inline-flex items-center justify-center cursor-pointer"
            style={
              editing
                ? { background: 'var(--nhp-accent)', color: 'var(--nhp-accent-fg)' }
                : { background: 'var(--nhp-tile)', color: 'var(--nhp-muted)' }
            }
            title="编辑/删除网址"
          >
            <Pencil className="w-3 h-3" />
          </button>
        </div>
      </div>

      {adding && (
        <form onSubmit={handleAdd} className="nhp-tile rounded-xl p-2.5 grid grid-cols-12 gap-2 text-xs">
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="站点名称"
            className="col-span-4 px-2 py-1.5 rounded-lg bg-[var(--nhp-card)] border border-[var(--nhp-border)] text-[var(--nhp-text)] outline-none"
          />
          <input
            type="text"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="网址 (如 github.com)"
            className="col-span-5 px-2 py-1.5 rounded-lg bg-[var(--nhp-card)] border border-[var(--nhp-border)] text-[var(--nhp-text)] outline-none"
          />
          <input
            type="text"
            value={group}
            onChange={(e) => setGroup(e.target.value)}
            placeholder="分组"
            className="col-span-3 px-2 py-1.5 rounded-lg bg-[var(--nhp-card)] border border-[var(--nhp-border)] text-[var(--nhp-text)] outline-none"
          />
          <div className="col-span-12 flex justify-end gap-1.5">
            <button
              type="button"
              onClick={() => setAdding(false)}
              className="px-2.5 py-1 rounded-lg text-[11px] text-[var(--nhp-muted)] cursor-pointer"
            >
              取消
            </button>
            <button
              type="submit"
              className="px-3 py-1 rounded-lg text-[11px] font-semibold cursor-pointer"
              style={{ background: 'var(--nhp-accent)', color: 'var(--nhp-accent-fg)' }}
            >
              保存到云端
            </button>
          </div>
        </form>
      )}

      {/* Shortcut Tiles */}
      <div className="grid grid-cols-3 sm:grid-cols-5 gap-2 flex-1 content-start overflow-y-auto nhp-scroll max-h-[195px]">
        {visible.map((item) => {
          let host = '';
          try {
            host = new URL(item.url).hostname.replace(/^www\./, '');
          } catch {
            host = item.url;
          }
          return (
            <div key={item.id} className="relative group/sc">
              <a
                href={item.url}
                target="_blank"
                rel="noopener noreferrer"
                className="nhp-tile rounded-xl p-2.5 flex flex-col items-center justify-center gap-1.5 text-center h-full transition-transform active:scale-95"
              >
                <div
                  className="w-8 h-8 rounded-xl flex items-center justify-center text-xs font-bold tracking-tight"
                  style={{
                    background: 'var(--nhp-accent-soft)',
                    color: 'var(--nhp-accent)',
                  }}
                >
                  {item.badge || item.title.slice(0, 2).toUpperCase()}
                </div>
                <div className="text-xs font-medium text-[var(--nhp-text)] truncate w-full">
                  {item.title}
                </div>
                <div className="text-[10px] text-[var(--nhp-muted)] truncate w-full">{host}</div>
              </a>
              {editing && (
                <button
                  type="button"
                  onClick={() => removeItem(item.id)}
                  className="absolute -top-1 -right-1 w-5 h-5 rounded-full flex items-center justify-center shadow cursor-pointer"
                  style={{ background: 'var(--nhp-danger)', color: '#fff' }}
                  aria-label="删除快捷方式"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
