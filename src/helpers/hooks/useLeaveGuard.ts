import { useEffect } from 'react';

let bypassLeaveGuard = false;

interface DesktopBridgeWindow extends Window {
  __PNM_ELECTRON_SDK__?: boolean;
  __PNM_ALLOW_WINDOW_CLOSE__?: boolean;
}

/**
 * Mark the current unload/navigation as intentional (e.g. clicking Leave/End
 * meeting, being disconnected, or switching breakout rooms) so the browser
 * does not show a spurious leave-confirmation prompt.
 */
export const suppressLeaveGuard = () => {
  bypassLeaveGuard = true;
};

/**
 * Mark the window as safe to close and close it immediately when running inside
 * the PlugNmeet Electron SDK popup window.
 */
export const requestCloseDesktopMeetingWindow = () => {
  suppressLeaveGuard();
  if (typeof window === 'undefined') {
    return;
  }
  const win = window as DesktopBridgeWindow;
  win.__PNM_ALLOW_WINDOW_CLOSE__ = true;
  if (win.__PNM_ELECTRON_SDK__) {
    window.close();
  }
};

/**
 * Reset suppression state (primarily for unit tests).
 */
export const resetLeaveGuardSuppression = () => {
  bypassLeaveGuard = false;
  if (typeof window !== 'undefined') {
    delete (window as DesktopBridgeWindow).__PNM_ALLOW_WINDOW_CLOSE__;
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
