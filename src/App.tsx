import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AdminDashboardView } from './components/AdminDashboardView';
import { AlarmBanner } from './components/AlarmBanner';
import { AmbientParticles } from './components/AmbientParticles';
import { BentoGrid } from './components/BentoGrid';
import { BottomDock } from './components/BottomDock';
import { CommandPalette } from './components/CommandPalette';
import { FloatWindowView } from './components/FloatWindowView';
import { AddCardModal } from './components/modals/AddCardModal';
import { AIExportAnalysisModal } from './components/modals/AIExportAnalysisModal';
import { FloatLauncherModal } from './components/modals/FloatLauncherModal';
import { FocusReportModal } from './components/modals/FocusReportModal';
import { InviteWelcomeModal } from './components/modals/InviteWelcomeModal';
import { ShareFriendModal } from './components/modals/ShareFriendModal';
import { SyncSettingsModal } from './components/modals/SyncSettingsModal';
import { ThemeStudioModal } from './components/modals/ThemeStudioModal';
import { PiPPortalHost, supportsDocumentPiP, syncStylesToWindow } from './components/PiPPortalHost';
import { TopBar } from './components/TopBar';
import { ZenOverlay } from './components/ZenOverlay';
import { fetchSharedTemplate, resolveShareOrigin } from './services/shareService';
import { isTauriDesktop } from './services/tauriBridge';
import { AppProvider, useApp } from './store/AppContext';
import type { ShareTemplatePayload } from './types';

function parseUrlParams() {
  const params = new URLSearchParams(window.location.search);
  const floatRaw = params.get('float');
  const floatIds = floatRaw
    ? floatRaw
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
    : [];
  const desktopIsland = params.get('desktop') === 'island';
  const inviteCode = (params.get('invite') || '').trim();
  const isAdminPage = params.get('admin') === '1' || window.location.pathname === '/admin';
  return { floatIds, desktopIsland, inviteCode, isAdminPage };
}

interface WorkspaceProps {
  focusReportOpen: boolean;
  setFocusReportOpen: (v: boolean) => void;
  pipWindow: Window | null;
  pipMount: HTMLElement | null;
  pipMode: 'cards' | 'island';
  pipCardIds: string[];
  closePiP: () => void;
  inviteCode: string;
}

const HomeWorkspace: React.FC<WorkspaceProps> = ({
  focusReportOpen,
  setFocusReportOpen,
  pipWindow,
  pipMount,
  pipMode,
  pipCardIds,
  closePiP,
  inviteCode,
}) => {
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [addCardOpen, setAddCardOpen] = useState(false);
  const [themeOpen, setThemeOpen] = useState(false);
  const [syncOpen, setSyncOpen] = useState(false);
  const [floatOpen, setFloatOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [adminOpen, setAdminOpen] = useState(false);
  const [aiExportOpen, setAiExportOpen] = useState(false);
  const [inviteTemplate, setInviteTemplate] = useState<ShareTemplatePayload | null>(null);
  const { activeAlerts, completeAlertTodo, snoozeAlertTodo, dismissAlertTodo, togglePrivacyMode } =
    useApp();

  // Global hotkeys: Cmd/Ctrl + K (Command Palette), Alt + P (Demo / Privacy Mode)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((v) => !v);
      } else if (e.altKey && !e.ctrlKey && !e.metaKey && e.key.toLowerCase() === 'p') {
        e.preventDefault();
        togglePrivacyMode();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [togglePrivacyMode]);

  // Load shared friend template if ?invite=<code> is in URL
  useEffect(() => {
    if (!inviteCode) return;
    const origin = resolveShareOrigin();
    fetchSharedTemplate(inviteCode, origin)
      .then((tpl) => {
        if (tpl) setInviteTemplate(tpl);
      })
      .catch(() => {
        // ignore invalid/expired invite codes silently
      });
  }, [inviteCode]);

  const dismissInvite = () => {
    setInviteTemplate(null);
    if (window.location.search.includes('invite=')) {
      const url = new URL(window.location.href);
      url.searchParams.delete('invite');
      window.history.replaceState({}, '', url.pathname + url.search + url.hash);
    }
  };

  return (
    <div className="min-h-screen flex flex-col relative">
      <AmbientParticles />
      <div className="relative z-10 flex flex-col min-h-screen">
        <TopBar
          onOpenPalette={() => setPaletteOpen(true)}
          onOpenTheme={() => setThemeOpen(true)}
          onOpenSync={() => setSyncOpen(true)}
          onOpenFloat={() => setFloatOpen(true)}
          onOpenShare={() => setShareOpen(true)}
        />

        <BentoGrid onOpenAddCard={() => setAddCardOpen(true)} />

        <BottomDock
          onOpenAddCard={() => setAddCardOpen(true)}
          onOpenTheme={() => setThemeOpen(true)}
          onOpenSync={() => setSyncOpen(true)}
        />
      </div>

      <ZenOverlay />
      <AlarmBanner
        alerts={activeAlerts}
        onComplete={completeAlertTodo}
        onSnooze={snoozeAlertTodo}
        onDismiss={dismissAlertTodo}
      />

      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        onOpenAddCard={() => setAddCardOpen(true)}
        onOpenTheme={() => setThemeOpen(true)}
        onOpenSync={() => setSyncOpen(true)}
      />

      <AddCardModal open={addCardOpen} onClose={() => setAddCardOpen(false)} />
      <ThemeStudioModal open={themeOpen} onClose={() => setThemeOpen(false)} />
      <SyncSettingsModal
        open={syncOpen}
        onClose={() => setSyncOpen(false)}
        onOpenAdmin={() => setAdminOpen(true)}
        onOpenAIExport={() => setAiExportOpen(true)}
      />
      <AIExportAnalysisModal open={aiExportOpen} onClose={() => setAiExportOpen(false)} />
      <FocusReportModal open={focusReportOpen} onClose={() => setFocusReportOpen(false)} />
      <FloatLauncherModal open={floatOpen} onClose={() => setFloatOpen(false)} />
      <ShareFriendModal open={shareOpen} onClose={() => setShareOpen(false)} />
      <InviteWelcomeModal
        template={inviteTemplate}
        inviteCode={inviteCode}
        onDismiss={dismissInvite}
      />
      {adminOpen && <AdminDashboardView onClose={() => setAdminOpen(false)} />}

      <PiPPortalHost
        pipWindow={pipWindow}
        pipMount={pipMount}
        pipMode={pipMode}
        cardIds={pipCardIds}
        onClose={closePiP}
      />
    </div>
  );
};

export function App() {
  const { floatIds, desktopIsland, inviteCode, isAdminPage } = useMemo(() => parseUrlParams(), []);
  const isDesktopIslandMode = desktopIsland || isTauriDesktop();
  const [focusReportOpen, setFocusReportOpen] = useState(false);

  // Ensure completely transparent frameless background when running as Windows Desktop Dynamic Island
  useEffect(() => {
    if (!isDesktopIslandMode) return;
    document.documentElement.classList.add('nhp-desktop-island');
    document.body.style.backgroundColor = 'transparent';
    document.body.style.backgroundImage = 'none';
    return () => {
      document.documentElement.classList.remove('nhp-desktop-island');
    };
  }, [isDesktopIslandMode]);

  // Document Picture-in-Picture (Always-on-Top Chrome floating window / Dynamic Island) state
  const [pipWindow, setPipWindow] = useState<Window | null>(null);
  const [pipMount, setPipMount] = useState<HTMLElement | null>(null);
  const [pipCardIds, setPipCardIds] = useState<string[]>([]);
  const [pipMode, setPipMode] = useState<'cards' | 'island'>('cards');
  const pipWinRef = useRef<Window | null>(null);

  const closePiP = useCallback(() => {
    if (pipWinRef.current && !pipWinRef.current.closed) {
      pipWinRef.current.close();
    }
    pipWinRef.current = null;
    setPipWindow(null);
    setPipMount(null);
    setPipCardIds([]);
  }, []);

  const requestPiP = useCallback(async (cardIds: string[]) => {
    if (!cardIds.length) return;

    if (!supportsDocumentPiP() || !window.documentPictureInPicture) {
      const base = window.location.href.split('?')[0].split('#')[0];
      const url = `${base}?float=${encodeURIComponent(cardIds.join(','))}`;
      window.open(url, `nhp-float-${cardIds.join('-')}`, 'popup=yes,width=430,height=560,resizable=yes');
      return;
    }

    try {
      if (pipWinRef.current && !pipWinRef.current.closed) {
        setPipMode('cards');
        setPipCardIds(cardIds);
        pipWinRef.current.document.title = 'newHomePage · 置顶悬浮窗';
        pipWinRef.current.focus();
        return;
      }

      const height = Math.min(760, Math.max(360, cardIds.length * 320 + 64));
      const win = await window.documentPictureInPicture.requestWindow({
        width: 420,
        height,
      });

      win.document.title = 'newHomePage · 置顶悬浮窗';
      syncStylesToWindow(win);

      const mount = win.document.createElement('div');
      mount.id = 'nhp-pip-root';
      win.document.body.appendChild(mount);

      win.addEventListener('pagehide', () => {
        pipWinRef.current = null;
        setPipWindow(null);
        setPipMount(null);
        setPipCardIds([]);
      });

      pipWinRef.current = win;
      setPipMode('cards');
      setPipWindow(win);
      setPipMount(mount);
      setPipCardIds(cardIds);
    } catch {
      const base = window.location.href.split('?')[0].split('#')[0];
      const url = `${base}?float=${encodeURIComponent(cardIds.join(','))}`;
      window.open(url, `nhp-float-${cardIds.join('-')}`, 'popup=yes,width=430,height=560,resizable=yes');
    }
  }, []);

  const requestIslandPiP = useCallback(async () => {
    const openFallback = () => {
      const base = window.location.href.split('?')[0].split('#')[0];
      const url = `${base}?float=island`;
      const left = Math.max(40, Math.round((window.screen.availWidth - 468) / 2));
      window.open(url, 'nhp-dynamic-island', `popup=yes,width=468,height=140,left=${left},top=16,resizable=yes`);
    };

    if (!supportsDocumentPiP() || !window.documentPictureInPicture) {
      openFallback();
      return;
    }

    try {
      if (pipWinRef.current && !pipWinRef.current.closed) {
        setPipMode('island');
        pipWinRef.current.document.title = 'newHomePage · 灵动岛';
        try {
          pipWinRef.current.resizeTo(468, 96);
        } catch {
          // ignore
        }
        pipWinRef.current.focus();
        return;
      }

      const win = await window.documentPictureInPicture.requestWindow({
        width: 560,
        height: 82,
      });

      win.document.title = 'newHomePage · 灵动岛';
      syncStylesToWindow(win);
      win.document.body.style.backgroundColor = '#0c0d11';
      win.document.body.style.backgroundImage = 'none';

      const mount = win.document.createElement('div');
      mount.id = 'nhp-pip-root';
      win.document.body.appendChild(mount);

      win.addEventListener('pagehide', () => {
        pipWinRef.current = null;
        setPipWindow(null);
        setPipMount(null);
        setPipCardIds([]);
      });

      pipWinRef.current = win;
      setPipMode('island');
      setPipWindow(win);
      setPipMount(mount);
    } catch {
      openFallback();
    }
  }, []);

  return (
    <AppProvider
      onOpenFocusReport={() => setFocusReportOpen(true)}
      onRequestPiP={requestPiP}
      onRequestIslandPiP={requestIslandPiP}
      onClosePiP={closePiP}
      pipCardIds={pipCardIds}
      pipMode={pipMode}
    >
      {isAdminPage ? (
        <AdminDashboardView standalone />
      ) : isDesktopIslandMode ? (
        <>
          <FloatWindowView cardIds={['island']} desktopMode />
          <FocusReportModal open={focusReportOpen} onClose={() => setFocusReportOpen(false)} />
        </>
      ) : floatIds.length > 0 ? (
        <>
          <FloatWindowView cardIds={floatIds} />
          <FocusReportModal open={focusReportOpen} onClose={() => setFocusReportOpen(false)} />
          <PiPPortalHost
            pipWindow={pipWindow}
            pipMount={pipMount}
            pipMode={pipMode}
            cardIds={pipCardIds}
            onClose={closePiP}
          />
        </>
      ) : (
        <HomeWorkspace
          focusReportOpen={focusReportOpen}
          setFocusReportOpen={setFocusReportOpen}
          pipWindow={pipWindow}
          pipMount={pipMount}
          pipMode={pipMode}
          pipCardIds={pipCardIds}
          closePiP={closePiP}
          inviteCode={inviteCode}
        />
      )}
    </AppProvider>
  );
}

export default App;
