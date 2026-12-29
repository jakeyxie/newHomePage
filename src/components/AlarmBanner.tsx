import React from 'react';
import { AlarmClock, BellRing, Check, X } from 'lucide-react';
import type { AgendaItem } from '../types';

interface AlarmBannerProps {
  alerts: AgendaItem[];
  onComplete: (id: string) => void;
  onSnooze: (id: string, minutes: number) => void;
  onDismiss: (id: string) => void;
}

export const AlarmBanner: React.FC<AlarmBannerProps> = ({
  alerts,
  onComplete,
  onSnooze,
  onDismiss,
}) => {
  if (alerts.length === 0) return null;

  return (
    <div className="fixed top-4 left-1/2 -translate-x-1/2 z-[70] w-[92vw] max-w-md space-y-2 pointer-events-none">
      {alerts.map((item) => (
        <div
          key={item.id}
          className="nhp-modal pointer-events-auto rounded-2xl p-3.5 shadow-2xl border border-[var(--nhp-accent)]/40 flex flex-col gap-2.5 animate-in fade-in slide-in-from-top-2"
        >
          <div className="flex items-start gap-2.5">
            <div
              className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 animate-bounce"
              style={{ background: 'var(--nhp-accent)', color: 'var(--nhp-accent-fg)' }}
            >
              <BellRing className="w-4 h-4" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold" style={{ color: 'var(--nhp-accent)' }}>
                <span>待办闹钟提醒</span>
                {item.remindTime && <span className="tabular-nums">· {item.remindTime}</span>}
              </div>
              <div className="text-sm font-bold text-[var(--nhp-text)] break-all line-clamp-2 mt-0.5">
                {item.text}
              </div>
              {item.detail && (
                <div className="text-xs text-[var(--nhp-muted)] line-clamp-2 mt-0.5">
                  {item.detail}
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={() => onDismiss(item.id)}
              className="w-6 h-6 rounded-full nhp-tile inline-flex items-center justify-center text-[var(--nhp-muted)] cursor-pointer shrink-0"
              aria-label="关闭提醒"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="flex items-center justify-end gap-1.5 text-xs">
            <button
              type="button"
              onClick={() => onSnooze(item.id, 10)}
              className="px-2.5 py-1.5 rounded-xl nhp-tile font-medium text-[var(--nhp-text)] inline-flex items-center gap-1 cursor-pointer"
            >
              <AlarmClock className="w-3.5 h-3.5" /> 10 分钟后提醒
            </button>
            <button
              type="button"
              onClick={() => onComplete(item.id)}
              className="px-3 py-1.5 rounded-xl font-semibold inline-flex items-center gap-1 cursor-pointer"
              style={{ background: 'var(--nhp-accent)', color: 'var(--nhp-accent-fg)' }}
            >
              <Check className="w-3.5 h-3.5" /> 标记完成
            </button>
          </div>
        </div>
      ))}
    </div>
  );
};
