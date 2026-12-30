import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Pin, X } from 'lucide-react';
import { useApp } from '../store/AppContext';
import { renderCardContent } from './cards/CardRegistry';
import { FloatingIslandContent } from './FloatingIslandContent';
import { Logo } from './Logo';

declare global {
  interface Window {
    documentPictureInPicture?: {
      requestWindow: (options?: { width?: number; height?: number }) => Promise<Window>;
      window: Window | null;
    };
  }
}

export function supportsDocumentPiP(): boolean {
  return typeof window !== 'undefined' && Boolean(window.documentPictureInPicture?.requestWindow);
}

export function syncStylesToWindow(targetWin: Window) {
  const srcDoc = document;
  const dstDoc = targetWin.document;

  // Copy stylesheets once if missing
  if (!dstDoc.querySelector('meta[data-nhp-styles="1"]')) {
    const marker = dstDoc.createElement('meta');
    marker.setAttribute('data-nhp-styles', '1');
    dstDoc.head.appendChild(marker);

    Array.from(srcDoc.styleSheets).forEach((sheet) => {
      try {
        const cssRules = Array.from(sheet.cssRules)
          .map((r) => r.cssText)
          .join('\n');
        const styleEl = dstDoc.createElement('style');
        styleEl.textContent = cssRules;
        dstDoc.head.appendChild(styleEl);
      } catch {
        if (sheet.href) {
          const link = dstDoc.createElement('link');
          link.rel = 'stylesheet';
          link.href = sheet.href;
          dstDoc.head.appendChild(link);
        }
      }
    });
  }

  // Mirror theme attribute, CSS custom tokens, and body background
  const themeAttr = srcDoc.documentElement.getAttribute('data-theme') || 'cream';
  dstDoc.documentElement.setAttribute('data-theme', themeAttr);

  for (const prop of ['--nhp-accent', '--nhp-accent-soft', '--nhp-blur', '--nhp-glass-opacity']) {
    const val = srcDoc.documentElement.style.getPropertyValue(prop);
    if (val) dstDoc.documentElement.style.setProperty(prop, val);
  }

  dstDoc.body.style.backgroundColor = srcDoc.body.style.backgroundColor;
  dstDoc.body.style.backgroundImage = srcDoc.body.style.backgroundImage;
  dstDoc.body.style.backgroundSize = 'cover';
  dstDoc.body.style.backgroundAttachment = 'fixed';
  dstDoc.body.style.margin = '0';
  dstDoc.body.style.padding = '0';
}

interface PiPPortalHostProps {
  pipWindow: Window | null;
  pipMount: HTMLElement | null;
  pipMode: 'cards' | 'island';
  cardIds: string[];
  onClose: () => void;
}

export const PiPPortalHost: React.FC<PiPPortalHostProps> = ({
  pipWindow,
  pipMount,
  pipMode,
  cardIds,
  onClose,
}) => {
  const { state } = useApp();
  const [islandExpanded, setIslandExpanded] = useState(false);

  // Keep PiP window theme tokens & background in live sync with main window!
  useEffect(() => {
    if (!pipWindow || pipWindow.closed) return;
    syncStylesToWindow(pipWindow);
    if (pipMode === 'island') {
      pipWindow.document.body.style.backgroundColor = '#0c0d11';
      pipWindow.document.body.style.backgroundImage = 'none';
    }
  }, [pipWindow, pipMode, state.theme]);

  useEffect(() => {
    if (pipMode !== 'island') setIslandExpanded(false);
  }, [pipMode, pipWindow]);

  if (!pipWindow || !pipMount) return null;

  if (pipMode === 'island') {
    const applyExpand = (next: boolean) => {
      setIslandExpanded(next);
      try {
        pipWindow.resizeTo(next ? 600 : 560, next ? 560 : 82);
      } catch {
        // OS or browser may ignore programmatic resize; content remains fully usable
      }
    };

    return createPortal(
      <FloatingIslandContent
        expanded={islandExpanded}
        onToggleExpand={() => applyExpand(!islandExpanded)}
        onCollapse={() => applyExpand(false)}
        onClose={onClose}
      />,
      pipMount
    );
  }

  if (cardIds.length === 0) return null;

  const allCards = state.boards.flatMap((b) => b.cards);
  const selected = cardIds
    .map((id) => allCards.find((c) => c.id === id))
    .filter((c): c is NonNullable<typeof c> => Boolean(c));

  if (selected.length === 0) return null;

  return createPortal(
    <div className="min-h-screen p-3 space-y-3 text-[var(--nhp-text)]">
      {/* Slim Always-on-Top Header */}
      <div className="flex items-center justify-between gap-2 pb-1">
        <div className="flex items-center gap-2 min-w-0">
          <Logo size={22} showWordmark={false} />
          <span className="text-xs font-semibold truncate flex items-center gap-1">
            <Pin className="w-3 h-3 text-[var(--nhp-accent)]" />
            置顶悬浮窗
          </span>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="px-2 py-1 rounded-lg nhp-surface text-[11px] text-[var(--nhp-muted)] hover:text-[var(--nhp-text)] inline-flex items-center gap-1 cursor-pointer"
        >
          <X className="w-3 h-3" /> 收回
        </button>
      </div>

      {/* Live Interactive Cards */}
      <div className="space-y-3">
        {selected.map((card) => {
          const rendered = renderCardContent(card);
          return (
            <section key={card.id} className="nhp-surface rounded-2xl p-3.5 flex flex-col">
              <div className="flex items-center justify-between gap-2 mb-2.5">
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="w-5 h-5 rounded-md flex items-center justify-center shrink-0"
                    style={{ background: 'var(--nhp-accent-soft)', color: 'var(--nhp-accent)' }}
                  >
                    {rendered.icon}
                  </span>
                  <h2 className="text-xs font-semibold text-[var(--nhp-text)] truncate">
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
    </div>,
    pipMount
  );
};
