import { useEffect } from 'react';

let bypassLeaveGuard = false;

/**
 * Mark the current unload/navigation as intentional (e.g. clicking Leave/End
 * meeting, being disconnected, or switching breakout rooms) so the browser
 * does not show a spurious leave-confirmation prompt.
 */
export const suppressLeaveGuard = () => {
  bypassLeaveGuard = true;
};

/**
 * Reset suppression state (primarily for unit tests).
 */
export const resetLeaveGuardSuppression = () => {
  bypassLeaveGuard = false;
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
