import React, { useState } from 'react';
import { Plus } from 'lucide-react';
import { useApp } from '../store/AppContext';
import { renderCardContent } from './cards/CardRegistry';
import { CardShell } from './CardShell';

interface BentoGridProps {
  onOpenAddCard: () => void;
}

export const BentoGrid: React.FC<BentoGridProps> = ({ onOpenAddCard }) => {
  const { activeBoard, reorderCards } = useApp();
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [overId, setOverId] = useState<string | null>(null);

  if (activeBoard.cards.length === 0) {
    return (
      <main className="w-full max-w-[1340px] mx-auto px-4 sm:px-6 safe-bottom pt-6">
        <div className="nhp-surface rounded-3xl py-16 px-6 text-center max-w-lg mx-auto">
          <div className="text-base font-semibold text-[var(--nhp-text)]">
            「{activeBoard.name}」还是空的
          </div>
          <p className="text-xs text-[var(--nhp-muted)] mt-2">
            挑选官方效率卡片，或用 AI 一句话生成专属于你的交互小工具。
          </p>
          <button
            type="button"
            onClick={onOpenAddCard}
            className="mt-5 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer"
            style={{ background: 'var(--nhp-accent)', color: 'var(--nhp-accent-fg)' }}
          >
            <Plus className="w-4 h-4" /> 添加卡片
          </button>
        </div>
      </main>
    );
  }

  return (
    <main className="w-full max-w-[1340px] mx-auto px-4 sm:px-6 safe-bottom pt-2">
      <div className="grid grid-cols-12 gap-3.5 sm:gap-4 auto-rows-min">
        {activeBoard.cards.map((card) => {
          const rendered = renderCardContent(card);
          return (
            <CardShell
              key={card.id}
              card={card}
              title={rendered.title}
              icon={rendered.icon}
              headerRight={rendered.headerRight}
              dragging={draggingId === card.id}
              dragOver={overId === card.id && draggingId !== card.id}
              onDragStart={() => setDraggingId(card.id)}
              onDragOver={(e) => {
                e.preventDefault();
                if (overId !== card.id) setOverId(card.id);
              }}
              onDrop={() => {
                if (draggingId && draggingId !== card.id) {
                  reorderCards(draggingId, card.id);
                }
                setDraggingId(null);
                setOverId(null);
              }}
              onDragEnd={() => {
                setDraggingId(null);
                setOverId(null);
              }}
            >
              {rendered.body}
            </CardShell>
          );
        })}
      </div>
    </main>
  );
};
