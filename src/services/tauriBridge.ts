/**
 * Zero-dependency bridge to Tauri 2.0 native Windows Desktop Island commands.
 * Uses `withGlobalTauri: true` so Web / Chrome Extension / iOS PWA builds incur 0 KB bundle overhead!
 */

interface TauriCore {
  invoke: <T = unknown>(cmd: string, args?: Record<string, unknown>) => Promise<T>;
}

interface TauriCurrentWindow {
  startDragging: () => Promise<void>;
  onMoved?: (cb: () => void) => Promise<() => void>;
}

interface TauriGlobal {
  core?: TauriCore;
  window?: {
    getCurrentWindow?: () => TauriCurrentWindow;
  };
}

function getTauriGlobal(): TauriGlobal | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as { __TAURI__?: TauriGlobal; __TAURI_INTERNALS__?: unknown };
  if (w.__TAURI__?.core?.invoke) return w.__TAURI__;
  return null;
}

export function isTauriDesktop(): boolean {
  if (typeof window === 'undefined') return false;
  const w = window as unknown as { __TAURI__?: unknown; __TAURI_INTERNALS__?: unknown };
  return Boolean(w.__TAURI__ || w.__TAURI_INTERNALS__);
}

export async function tauriSetIslandExpanded(
  expanded: boolean,
  width = 580,
  height?: number
): Promise<void> {
  const t = getTauriGlobal();
  if (!t?.core) return;
  try {
    await t.core.invoke('set_island_expanded', {
      expanded,
      width,
      height: height ?? (expanded ? 580 : 66),
    });
  } catch {
    // ignore outside desktop
  }
}

export async function tauriCenterIslandTop(): Promise<void> {
  const t = getTauriGlobal();
  if (!t?.core) return;
  try {
    await t.core.invoke('center_island_top');
  } catch {
    // ignore
  }
}

export async function tauriSaveIslandPosition(): Promise<void> {
  const t = getTauriGlobal();
  if (!t?.core) return;
  try {
    await t.core.invoke('save_island_position');
  } catch {
    // ignore
  }
}

export async function tauriHideIsland(): Promise<void> {
  const t = getTauriGlobal();
  if (!t?.core) return;
  try {
    await t.core.invoke('hide_island');
  } catch {
    // ignore
  }
}

export async function tauriOpenExternal(url: string): Promise<void> {
  const t = getTauriGlobal();
  if (t?.core) {
    try {
      await t.core.invoke('open_external_url', { url });
      return;
    } catch {
      // fall through
    }
  }
  window.open(url, '_blank', 'noopener,noreferrer');
}

export async function tauriStartDragging(): Promise<void> {
  const t = getTauriGlobal();
  try {
    await t?.window?.getCurrentWindow?.().startDragging();
  } catch {
    // ignore
  }
}

export async function tauriGetAutostart(): Promise<boolean> {
  const t = getTauriGlobal();
  if (!t?.core) return false;
  try {
    return Boolean(await t.core.invoke<boolean>('get_autostart_enabled'));
  } catch {
    return false;
  }
}

export async function tauriSetAutostart(enabled: boolean): Promise<boolean> {
  const t = getTauriGlobal();
  if (!t?.core) return false;
  try {
    return Boolean(await t.core.invoke<boolean>('set_autostart_enabled', { enabled }));
  } catch {
    return false;
  }
}
