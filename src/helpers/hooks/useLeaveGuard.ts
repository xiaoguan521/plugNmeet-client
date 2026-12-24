import { useEffect } from 'react';

let bypassLeaveGuard = false;

export interface HostBridgeWindow extends Window {
  __PNM_ELECTRON_SDK__?: boolean;
  __PNM_MOBILE_SDK__?: boolean;
  __PNM_ALLOW_WINDOW_CLOSE__?: boolean;
  PnmNative?: {
    postMessage: (msg: string) => void;
    closeMeeting?: () => void;
  };
}

export const isMeetingSdkWindow = (win: HostBridgeWindow) =>
  Boolean(win.__PNM_ELECTRON_SDK__ || win.__PNM_MOBILE_SDK__);

/**
 * Mark the current unload/navigation as intentional (e.g. clicking Leave/End
 * meeting, being disconnected, or switching breakout rooms) so the browser
 * does not show a spurious leave-confirmation prompt.
 */
export const suppressLeaveGuard = () => {
  bypassLeaveGuard = true;
};

export interface CloseMeetingWindowOptions {
  /**
   * Whether a regular desktop browser tab is allowed to auto-close (e.g. skip
   * when a logoutUrl redirect or breakout-room return is expected, or on
   * non-desktop / recorder sessions).
   */
  allowBrowserClose?: boolean;
}

const isDesktopBrowserTab = (win: HostBridgeWindow) => {
  if (typeof navigator === 'undefined') {
    return false;
  }
  return (
    win.top === win &&
    !win.PnmNative &&
    !win.ReactNativeWebView &&
    !(navigator.maxTouchPoints > 0 && /Macintosh/i.test(navigator.userAgent)) &&
    !/\b(Electron|Android|Mobile|iPhone|iPad|iPod|OpenHarmony|HarmonyOS)\b/i.test(
      navigator.userAgent,
    )
  );
};

/**
 * Mark the window as safe to close and close/notify the native host when running
 * inside the PlugNmeet Electron SDK popup window, Mobile SDK (Android/iOS/HarmonyOS),
 * or a regular desktop browser tab when allowed.
 */
export const requestCloseDesktopMeetingWindow = (options?: CloseMeetingWindowOptions) => {
  suppressLeaveGuard();
  if (typeof window === 'undefined') {
    return;
  }
  const win = window as HostBridgeWindow;
  win.__PNM_ALLOW_WINDOW_CLOSE__ = true;
  if (win.__PNM_ELECTRON_SDK__) {
    window.close();
    return;
  }
  if (win.__PNM_MOBILE_SDK__) {
    if (typeof win.PnmNative?.closeMeeting === 'function') {
      win.PnmNative.closeMeeting();
    } else if (typeof win.webkit?.messageHandlers?.pnmCloseMeeting?.postMessage === 'function') {
      // oxlint-disable-next-line unicorn/require-post-message-target-origin
      win.webkit.messageHandlers.pnmCloseMeeting.postMessage('close');
    } else {
      window.close();
    }
    return;
  }

  if (options?.allowBrowserClose !== false && isDesktopBrowserTab(win)) {
    if (typeof document !== 'undefined' && document.fullscreenElement) {
      void document.exitFullscreen?.().catch(() => {});
    }
    window.close();
  }
};

/**
 * Reset suppression state (primarily for unit tests).
 */
export const resetLeaveGuardSuppression = () => {
  bypassLeaveGuard = false;
  if (typeof window !== 'undefined') {
    delete (window as HostBridgeWindow).__PNM_ALLOW_WINDOW_CLOSE__;
  }
};

export const handleLeaveGuardBeforeUnload = (event: BeforeUnloadEvent) => {
  if (bypassLeaveGuard) {
    return;
  }
  event.preventDefault();
  // Required for Chromium-based browsers to show the native confirmation dialog.
  event.returnValue = '';
};

/**
 * Prompt the user before accidentally closing or refreshing the browser tab
 * while actively in a meeting.
 */
const useLeaveGuard = (enabled: boolean) => {
  useEffect(() => {
    if (!enabled) {
      return;
    }

    window.addEventListener('beforeunload', handleLeaveGuardBeforeUnload);
    return () => {
      window.removeEventListener('beforeunload', handleLeaveGuardBeforeUnload);
    };
  }, [enabled]);
};

export default useLeaveGuard;
