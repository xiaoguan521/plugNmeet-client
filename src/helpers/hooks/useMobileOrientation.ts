import { useCallback, useEffect, useState } from 'react';

const FORCED_LANDSCAPE_CLASS = 'mobile-forced-landscape';

type OrientationMode = 'auto' | 'native-landscape' | 'css-landscape';

type OrientationWithOptionalLock = {
  lock?: (orientation: 'landscape' | 'portrait' | 'natural' | 'any') => Promise<void>;
  unlock?: () => void;
};

const listeners = new Set<(mode: OrientationMode) => void>();
let currentMode: OrientationMode = 'auto';

function notifyListeners(mode: OrientationMode) {
  currentMode = mode;
  listeners.forEach((fn) => fn(mode));
}

function setCssLandscape(enabled: boolean) {
  document.documentElement.classList.toggle(FORCED_LANDSCAPE_CLASS, enabled);
  document.body.classList.toggle(FORCED_LANDSCAPE_CLASS, enabled);
}

/**
 * Shared mobile orientation switcher:
 * 1. Tries native Fullscreen + ScreenOrientation.lock('landscape') first (Android Chrome / WebViews).
 * 2. Falls back to CSS 90deg full-viewport landscape rotation when native lock is unsupported (e.g. iOS Safari or portrait-locked WebViews).
 */
export function useMobileOrientationToggle() {
  const [mode, setMode] = useState<OrientationMode>(currentMode);

  useEffect(() => {
    const handler = (next: OrientationMode) => setMode(next);
    listeners.add(handler);
    return () => {
      listeners.delete(handler);
    };
  }, []);

  // If the user physically rotates the phone to landscape while in CSS-rotated mode, auto-exit CSS rotation to avoid double rotation.
  useEffect(() => {
    const onResizeOrRotate = () => {
      if (currentMode === 'css-landscape' && window.innerWidth > window.innerHeight) {
        setCssLandscape(false);
        notifyListeners('auto');
      }
    };
    const onFullscreenChange = () => {
      if (currentMode === 'native-landscape' && !document.fullscreenElement) {
        const orientation = window.screen?.orientation as OrientationWithOptionalLock | undefined;
        try {
          orientation?.unlock?.();
        } catch {
          // Ignore unlock errors on unsupported browsers.
        }
        notifyListeners('auto');
      }
    };

    window.addEventListener('resize', onResizeOrRotate);
    window.addEventListener('orientationchange', onResizeOrRotate);
    document.addEventListener('fullscreenchange', onFullscreenChange);
    return () => {
      window.removeEventListener('resize', onResizeOrRotate);
      window.removeEventListener('orientationchange', onResizeOrRotate);
      document.removeEventListener('fullscreenchange', onFullscreenChange);
    };
  }, []);

  const exitForcedLandscape = useCallback(async () => {
    const orientation = window.screen?.orientation as OrientationWithOptionalLock | undefined;
    if (currentMode === 'native-landscape') {
      try {
        orientation?.unlock?.();
      } catch {
        // Ignore unlock errors.
      }
      if (document.fullscreenElement) {
        try {
          await document.exitFullscreen();
        } catch {
          // Ignore fullscreen exit errors.
        }
      }
    }
    setCssLandscape(false);
    notifyListeners('auto');
  }, []);

  const enterForcedLandscape = useCallback(async () => {
    const orientation = window.screen?.orientation as OrientationWithOptionalLock | undefined;

    if (document.documentElement.requestFullscreen && orientation?.lock) {
      try {
        if (!document.fullscreenElement) {
          await document.documentElement.requestFullscreen();
        }
        await orientation.lock('landscape');
        notifyListeners('native-landscape');
        return;
      } catch {
        // Native orientation lock blocked or unsupported (iOS Safari / portrait-locked WebView):
        // exit fullscreen if entered and fall back to CSS rotation.
        if (document.fullscreenElement) {
          try {
            await document.exitFullscreen();
          } catch {
            // Ignore.
          }
        }
      }
    }

    if (window.innerHeight > window.innerWidth) {
      setCssLandscape(true);
      notifyListeners('css-landscape');
    }
  }, []);

  const toggleOrientation = useCallback(async () => {
    if (currentMode !== 'auto') {
      await exitForcedLandscape();
      return;
    }
    await enterForcedLandscape();
  }, [enterForcedLandscape, exitForcedLandscape]);

  return {
    isForcedLandscape: mode !== 'auto',
    isCssRotated: mode === 'css-landscape',
    toggleOrientation,
    exitForcedLandscape,
  };
}
