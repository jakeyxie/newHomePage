import React, { useState } from 'react';
import { ExternalLink, Pin } from 'lucide-react';
import { useApp } from '../store/AppContext';
import { renderCardContent } from './cards/CardRegistry';
import { FloatingIslandContent } from './FloatingIslandContent';
import { Logo } from './Logo';
import { supportsDocumentPiP } from './PiPPortalHost';

interface FloatWindowViewProps {
  cardIds: string[];
  desktopMode?: boolean;
}

export const FloatWindowView: React.FC<FloatWindowViewProps> = ({
  cardIds,
  desktopMode = false,
}) => {
  const { state, floatCardsInPiP } = useApp();
  // Desktop native Dynamic Island starts cleanly collapsed as a sleek top capsule; popup window starts expanded
  const [islandExpanded, setIslandExpanded] = useState(!desktopMode);

  if (cardIds.length === 1 && cardIds[0] === 'island') {
    const applyExpand = (next: boolean) => {
      setIslandExpanded(next);
      if (!desktopMode) {
        try {
          window.resizeTo(580, next ? 580 : 120);
        } catch {
          // ignore if popup resize restricted
        }
      }
    };
    return (
      <FloatingIslandContent
        expanded={islandExpanded}
        onToggleExpand={() => applyExpand(!islandExpanded)}
        onCollapse={() => applyExpand(false)}
        onClose={desktopMode ? undefined : () => window.close()}
        desktopMode={desktopMode}
      />
    );
  }

  const allCards = state.boards.flatMap((b) => b.cards);

  const selected = cardIds
    .map((id) => allCards.find((c) => c.id === id))
    .filter((c): c is NonNullable<typeof c> => Boolean(c));

  const mainHomeUrl = window.location.href.split('?')[0].split('#')[0];

  return (
    <div className="min-h-screen p-3 sm:p-4 space-y-3">
      <header className="flex items-center justify-between gap-2 pb-1">
        <div className="flex items-center gap-2 min-w-0">
          <Logo size={24} showWordmark={false} />
          <span className="text-xs font-bold text-[var(--nhp-text)] truncate">
            newHomePage 桌面挂件
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {supportsDocumentPiP() && selected.length > 0 && (
            <button
              type="button"
              onClick={() => void floatCardsInPiP(selected.map((c) => c.id))}
              className="px-2 py-1 rounded-lg text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer"
              style={{ background: 'var(--nhp-accent-soft)', color: 'var(--nhp-accent)' }}
              title="转为永远置顶在所有软件上方的悬浮窗"
            >
              <Pin className="w-3 h-3" /> 置顶
            </button>
          )}
          <a
            href={mainHomeUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="px-2 py-1 rounded-lg nhp-surface text-[11px] text-[var(--nhp-muted)] hover:text-[var(--nhp-text)] inline-flex items-center gap-1"
          >
            完整首页 <ExternalLink className="w-3 h-3" />
          </a>
        </div>
      </header>

      {selected.length === 0 ? (
        <div className="nhp-surface rounded-2xl p-6 text-center text-xs text-[var(--nhp-muted)]">
          未找到指定的卡片，可能已被移除。
        </div>
      ) : (
        <div className="space-y-3">
          {selected.map((card) => {
            const rendered = renderCardContent(card);
            return (
              <section key={card.id} className="nhp-surface rounded-2xl p-4 flex flex-col">
                <div className="flex items-center justify-between gap-2 mb-3">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="w-6 h-6 rounded-lg flex items-center justify-center shrink-0"
                      style={{ background: 'var(--nhp-accent-soft)', color: 'var(--nhp-accent)' }}
                    >
                      {rendered.icon}
                    </span>
                    <h2 className="text-sm font-semibold text-[var(--nhp-text)] truncate">
                      {card.title || rendered.title}
                    </h2>
                  </div>
                  {rendered.headerRight}
                </div>
                <div className="flex-1 min-h-0 flex flex-col">{rendered.body}</div>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
};
