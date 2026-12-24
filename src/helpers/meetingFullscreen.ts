import { store } from '../store';
import { UserDeviceType } from '../store/slices/interfaces/session';
import { type HostBridgeWindow, isMeetingSdkWindow } from './hooks/useLeaveGuard';
import { isHybridMode } from './nativeBridge/hybridMode';

export const canUseMeetingFullscreen = () => {
  const win = window as HostBridgeWindow;
  return (
    window.top === window &&
    store.getState().session.userDeviceType === UserDeviceType.DESKTOP &&
    !isHybridMode() &&
    !isMeetingSdkWindow(win) &&
    !win.PnmNative &&
    !win.ReactNativeWebView &&
    // iPadOS can report a desktop Mac UA even with just one exposed touch point.
    !(navigator.maxTouchPoints > 0 && /Macintosh/i.test(navigator.userAgent)) &&
    !/\b(Electron|Android|Mobile|OpenHarmony|HarmonyOS)\b/i.test(navigator.userAgent) &&
    document.fullscreenEnabled &&
    typeof document.documentElement.requestFullscreen === 'function' &&
    typeof document.exitFullscreen === 'function'
  );
};

// The root includes the menu and dialog portals attached to document.body.
export const isMeetingFullscreen = () =>
  document.fullscreenElement === document.documentElement && canUseMeetingFullscreen();

export const subscribeMeetingFullscreen = (onChange: () => void) => {
  if (!canUseMeetingFullscreen()) return () => {};
  document.addEventListener('fullscreenchange', onChange);
  return () => document.removeEventListener('fullscreenchange', onChange);
};

const enterMeetingFullscreen = () =>
  document.documentElement.requestFullscreen({ navigationUI: 'hide' });

export const toggleMeetingFullscreen = async () => {
  if (!canUseMeetingFullscreen()) return;
  if (document.fullscreenElement === document.documentElement) {
    await document.exitFullscreen();
  } else if (!document.fullscreenElement) {
    await enterMeetingFullscreen();
  }
};

let promptVisible = false;
let activePrompt: { dismiss: () => void; enter: () => Promise<void> } | undefined;
const promptListeners = new Set<() => void>();

const setPromptVisible = (next: boolean) => {
  if (promptVisible === next) return;
  promptVisible = next;
  promptListeners.forEach((listener) => listener());
};

export const isFullscreenPromptVisible = () =>
  promptVisible && !document.fullscreenElement && canUseMeetingFullscreen();

export const subscribeFullscreenPrompt = (onChange: () => void) => {
  promptListeners.add(onChange);
  return () => {
    promptListeners.delete(onChange);
  };
};

export const dismissFullscreenPrompt = () => activePrompt?.dismiss();

export const enterMeetingFullscreenFromPrompt = async () => activePrompt?.enter();

/** Start once for a verified meeting, including rooms that skip the join screen. */
export const startMeetingFullscreen = () => {
  dismissFullscreenPrompt();
  if (!canUseMeetingFullscreen() || document.fullscreenElement) {
    return;
  }

  const pending = new AbortController();
  const { signal } = pending;
  const stop = () => {
    pending.abort();
    if (activePrompt?.dismiss === stop) {
      activePrompt = undefined;
      setPromptVisible(false);
    }
  };
  let disposed = false;
  let requesting = false;
  let userAttempted = false;

  const showPromptIfStillPending = () => {
    if (!signal.aborted && !disposed && !document.fullscreenElement && canUseMeetingFullscreen()) {
      setPromptVisible(true);
    }
  };

  const enter = async (source: 'automatic' | 'click' | 'prompt') => {
    if (signal.aborted || requesting) return;
    if (document.fullscreenElement || !canUseMeetingFullscreen()) {
      stop();
      return;
    }
    if (source !== 'automatic') {
      // Only the prompt can retry after the first user action, even if permission arrives late.
      userAttempted = true;
      document.removeEventListener('click', onClick);
    }
    requesting = true;
    try {
      await enterMeetingFullscreen();
      stop();
      if (disposed && isMeetingFullscreen()) await document.exitFullscreen();
    } catch (error) {
      requesting = false;
      showPromptIfStillPending();
      if (source === 'prompt' && !signal.aborted) throw error;
    }
  };

  // Run after meeting controls so screen sharing and PiP keep their user activation.
  const onClick = (event: MouseEvent) => {
    if (
      requesting ||
      !event.isTrusted ||
      event.defaultPrevented ||
      navigator.userActivation?.isActive === false
    ) {
      return;
    }
    if (
      event.target instanceof Element &&
      event.target.closest(
        'a, input, textarea, select, [contenteditable], [role="menuitem"], .footer-right, ' +
          '.share-screen, .cam-pip, .cam-fullscreen, .screen-share-video [role="toolbar"], ' +
          '.fullscreen-prompt-banner',
      )
    ) {
      return;
    }
    void enter('click');
  };
  activePrompt = { dismiss: stop, enter: () => enter('prompt') };
  document.addEventListener('click', onClick, { signal });
  // A manual or media fullscreen action also cancels any pending automatic entry.
  document.addEventListener('fullscreenchange', stop, { signal });

  if (navigator.userActivation?.isActive) {
    void enter('automatic');
  } else if (navigator.permissions?.query) {
    // Managed Chromium browsers can grant automatic fullscreen for the meeting origin.
    const permission = { name: 'fullscreen' as PermissionName, allowWithoutGesture: true };
    void navigator.permissions
      .query(permission)
      .then((status) => {
        if (userAttempted || signal.aborted) return;
        if (status.state === 'granted') {
          void enter('automatic');
        } else {
          showPromptIfStillPending();
        }
      })
      .catch(() => {
        // Browsers without this permission descriptor require a user click.
        showPromptIfStillPending();
      });
  } else {
    showPromptIfStillPending();
  }

  return () => {
    disposed = true;
    stop();
    if (isMeetingFullscreen()) void document.exitFullscreen().catch(() => {});
  };
};
