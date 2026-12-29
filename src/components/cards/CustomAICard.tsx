import React, { useEffect, useRef } from 'react';
import { useApp } from '../../store/AppContext';
import type { CardInstance } from '../../types';

interface CustomAICardProps {
  card: CardInstance;
}

function readCurrentThemeTokens(): Record<string, string> {
  const cs = getComputedStyle(document.documentElement);
  const pick = (name: string, fallback: string) => cs.getPropertyValue(name).trim() || fallback;
  return {
    '--nhp-card': pick('--nhp-card', '#ffffff'),
    '--nhp-tile': pick('--nhp-tile', '#f4efe8'),
    '--nhp-text': pick('--nhp-text', '#292524'),
    '--nhp-muted': pick('--nhp-muted', '#78716c'),
    '--nhp-accent': pick('--nhp-accent', '#e06d1c'),
    '--nhp-border': pick('--nhp-border', 'rgba(41,37,36,0.1)'),
  };
}

export const CustomAICard: React.FC<CustomAICardProps> = ({ card }) => {
  const { state, updateCustomCardData } = useApp();
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const readyRef = useRef(false);

  const sendRender = () => {
    const win = iframeRef.current?.contentWindow;
    if (!win || !card.custom) return;
    win.postMessage(
      {
        type: 'NHP_RENDER_CARD',
        payload: {
          cardId: card.id,
          html: card.custom.html,
          css: card.custom.css,
          js: card.custom.js,
          data: card.custom.data || {},
          themeTokens: readCurrentThemeTokens(),
        },
      },
      '*'
    );
  };

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.source !== iframeRef.current?.contentWindow) return;
      const msg = event.data;
      if (!msg || typeof msg !== 'object') return;
      if (msg.type === 'NHP_SANDBOX_READY') {
        readyRef.current = true;
        sendRender();
      } else if (msg.type === 'NHP_CARD_SAVE_DATA' && msg.cardId === card.id) {
        updateCustomCardData(card.id, (msg.data || {}) as Record<string, unknown>);
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [card.id]);

  // Re-sync CSS theme tokens live whenever user switches Warm Cream / Dark / Glass!
  useEffect(() => {
    if (!readyRef.current) return;
    const id = window.setTimeout(() => {
      iframeRef.current?.contentWindow?.postMessage(
        { type: 'NHP_UPDATE_THEME', themeTokens: readCurrentThemeTokens() },
        '*'
      );
    }, 30);
    return () => window.clearTimeout(id);
  }, [state.theme]);

  if (!card.custom) {
    return <div className="text-xs text-[var(--nhp-muted)]">无效的自定义卡片</div>;
  }

  return (
    <div className="flex-1 min-h-[175px] w-full">
      <iframe
        ref={iframeRef}
        src="./sandbox.html"
        sandbox="allow-scripts"
        title={card.custom.title}
        className="w-full h-full min-h-[185px] border-0 bg-transparent rounded-xl"
      />
    </div>
  );
};
