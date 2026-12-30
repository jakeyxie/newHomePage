import React from 'react';
import { createPortal } from 'react-dom';
import { Settings2, X } from 'lucide-react';
import { IslandEditorPanel } from '../IslandEditorPanel';

interface IslandEditorModalProps {
  open: boolean;
  onClose: () => void;
}

export const IslandEditorModal: React.FC<IslandEditorModalProps> = ({ open, onClose }) => {
  if (!open) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/50 backdrop-blur-sm p-3 sm:p-5"
      onClick={onClose}
    >
      <div
        className="nhp-modal w-full max-w-xl h-[min(82vh,640px)] rounded-3xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--nhp-border)] shrink-0">
          <div>
            <h3 className="text-base font-bold text-[var(--nhp-text)] flex items-center gap-2">
              <Settings2 className="w-4 h-4 text-[var(--nhp-accent)]" />
              自定义灵动岛
            </h3>
            <p className="text-xs text-[var(--nhp-muted)] mt-0.5">
              自由勾选排序收起态微件，并将看板中任意卡片挂载到展开态快捷面板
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

        <div className="flex-1 min-h-0 p-5 flex flex-col">
          <IslandEditorPanel onDone={onClose} />
        </div>
      </div>
    </div>,
    document.body
  );
};
