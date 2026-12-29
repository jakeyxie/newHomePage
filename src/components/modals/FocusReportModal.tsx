import React from 'react';
import { BarChart3, Plus, X } from 'lucide-react';
import { useApp } from '../../store/AppContext';
import { FocusHeatmapCard } from '../cards/FocusHeatmapCard';

interface FocusReportModalProps {
  open: boolean;
  onClose: () => void;
}

export const FocusReportModal: React.FC<FocusReportModalProps> = ({ open, onClose }) => {
  const { activeBoard, addCard, state } = useApp();

  if (!open) return null;

  const hasCardOnBoard = activeBoard.cards.some((c) => c.type === 'focus-heatmap');
  const recentSessions = (state.data.focusLog?.sessions || []).slice(0, 8);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 backdrop-blur-sm p-3 sm:p-5"
      onClick={onClose}
    >
      <div
        className="nhp-modal w-full max-w-3xl max-h-[88vh] rounded-3xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--nhp-border)]">
          <div className="flex items-center gap-2.5">
            <span
              className="w-8 h-8 rounded-xl flex items-center justify-center"
              style={{ background: 'var(--nhp-accent-soft)', color: 'var(--nhp-accent)' }}
            >
              <BarChart3 className="w-4 h-4" />
            </span>
            <div>
              <h3 className="text-base font-bold text-[var(--nhp-text)]">全年专注统计报告</h3>
              <p className="text-xs text-[var(--nhp-muted)]">
                自动记录每一轮番茄钟，也可随时补记离线阅读与学习时长
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {!hasCardOnBoard && (
              <button
                type="button"
                onClick={() => {
                  addCard({
                    id: `c-focus-heatmap-${Date.now()}`,
                    type: 'focus-heatmap',
                    size: 'large',
                  });
                  onClose();
                }}
                className="px-3 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                style={{ background: 'var(--nhp-accent)', color: 'var(--nhp-accent-fg)' }}
              >
                <Plus className="w-3.5 h-3.5" /> 固定到当前看板
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 rounded-full nhp-tile inline-flex items-center justify-center text-[var(--nhp-muted)] hover:text-[var(--nhp-text)] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto nhp-scroll p-5 space-y-5">
          <div className="nhp-surface rounded-2xl p-4">
            <FocusHeatmapCard />
          </div>

          <div className="space-y-2">
            <div className="text-xs font-semibold text-[var(--nhp-text)]">最近专注明细</div>
            {recentSessions.length === 0 ? (
              <div className="nhp-tile rounded-xl py-6 text-center text-xs text-[var(--nhp-muted)]">
                暂无记录，启动一轮番茄钟或点击上方「+ 补记」试试吧
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {recentSessions.map((s) => (
                  <div
                    key={s.id}
                    className="nhp-tile rounded-xl px-3 py-2 flex items-center justify-between text-xs"
                  >
                    <div>
                      <div className="font-medium text-[var(--nhp-text)]">{s.label}</div>
                      <div className="text-[10px] text-[var(--nhp-muted)] tabular-nums">{s.date}</div>
                    </div>
                    <span
                      className="px-2 py-0.5 rounded-full text-[11px] font-semibold tabular-nums"
                      style={{ background: 'var(--nhp-accent-soft)', color: 'var(--nhp-accent)' }}
                    >
                      +{s.minutes} 分钟
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
