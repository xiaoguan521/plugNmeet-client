import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { debounce } from 'es-toolkit';
import type { Room } from 'livekit-client';
import MobileDetect from 'mobile-detect';
import NoSleep from 'nosleep.js';

import {
  setActiveSidePanel,
  updateDeviceOrientation,
  updateScreenHeight,
  updateScreenWidth,
} from '../../store/slices/bottomIconsActivitySlice';
import { store, useAppDispatch } from '../../store';
import { updateUserDeviceType } from '../../store/slices/sessionSlice';
import { UserDeviceType } from '../../store/slices/interfaces/session';
import { triggerRefreshWhiteboard } from '../../store/slices/whiteboard';
import { NATIVE_CAPABILITIES_EVENT } from '../nativeBridge/controls';

const RESIZE_DEBOUNCE_DELAY_MS = 150;
const SCREEN_HEIGHT_DEBOUNCE_DELAY_MS = 500;
const SIDE_PANEL_BREAKPOINT_PX = 1024;
// Distinguishes unfolded foldables & tablets (viewport width & screen short side >= 600px)
// from regular phones (even in landscape) without being affected by soft-keyboard height changes.
const FOLDABLE_TABLET_MIN_SIDE_PX = 600;

const resolveSmallDeviceType = (width: number, height: number): UserDeviceType => {
  const screenW = window.screen?.width ?? 0;
  const screenH = window.screen?.height ?? 0;
  const shortSide =
    screenW > 0 && screenH > 0 ? Math.min(screenW, screenH) : Math.min(width, height);
  return width >= FOLDABLE_TABLET_MIN_SIDE_PX && shortSide >= FOLDABLE_TABLET_MIN_SIDE_PX
    ? UserDeviceType.TABLET
    : UserDeviceType.MOBILE;
};

const useWatchWindowSize = (currentRoom: Room | undefined) => {
  const dispatch = useAppDispatch();
  const noSleepRef = useRef<NoSleep | null>(null);
  const prevWidthRef = useRef(window.innerWidth);
  const isSmallDeviceRef = useRef(false);
  const osClassRef = useRef('');

  const [deviceClass, setDeviceClass] = useState<string>('');
  const [orientationClass, setOrientationClass] = useState<string>('landscape-device');
  const [screenHeight, setScreenHeight] = useState<string>('');

  const adjustScreenSize = useCallback(() => {
    setScreenHeight(`${window.innerHeight}px`);
  }, []);

  const debouncedAdjustScreenSize = useMemo(
    () => debounce(adjustScreenSize, SCREEN_HEIGHT_DEBOUNCE_DELAY_MS),
    [adjustScreenSize],
  );

  const debouncedDispatchWidth = useMemo(
    () =>
      debounce((width: number) => {
        dispatch(updateScreenWidth(width));

        const isActiveWhiteboard = store.getState().bottomIconsActivity.isActiveWhiteboard;

        if (isActiveWhiteboard) {
          dispatch(triggerRefreshWhiteboard());
        }
      }, RESIZE_DEBOUNCE_DELAY_MS),
    [dispatch],
  );

  useEffect(() => {
    debouncedAdjustScreenSize();

    return () => {
      debouncedAdjustScreenSize.cancel();
    };
    // oxlint-disable-next-line react/exhaustive-effect-dependencies
  }, [debouncedAdjustScreenSize, currentRoom?.state]);

  useEffect(() => {
    const handleResize = (width: number, height: number) => {
      dispatch(updateScreenHeight(height));
      adjustScreenSize();
      debouncedDispatchWidth(width);

      const activeSidePanel = store.getState().bottomIconsActivity.activeSidePanel;
      const widthChanged = width !== prevWidthRef.current;

      if (
        prevWidthRef.current >= SIDE_PANEL_BREAKPOINT_PX &&
        width < SIDE_PANEL_BREAKPOINT_PX &&
        activeSidePanel
      ) {
        dispatch(setActiveSidePanel(null));
      }
      prevWidthRef.current = width;

      // Skip height-only resizes (soft keyboard open/close) to avoid layout flicker on unfolded foldables.
      if (isSmallDeviceRef.current && widthChanged && width > 0 && height > 0) {
        const nextType = resolveSmallDeviceType(width, height);
        if (store.getState().session.userDeviceType !== nextType) {
          dispatch(updateUserDeviceType(nextType));
          const typeClass = nextType === UserDeviceType.TABLET ? 'is-tablet' : 'is-mobile';
          setDeviceClass(osClassRef.current ? `${typeClass} ${osClassRef.current}` : typeClass);
        }
      }
    };

    const resizeObserver = new ResizeObserver((entries) => {
      const entry = entries[0];

      if (!entry) {
        return;
      }

      const { width, height } = entry.contentRect;

      handleResize(Math.round(width), Math.round(height));
    });

    resizeObserver.observe(document.body);

    dispatch(updateScreenHeight(window.innerHeight));

    // Runs once on mount; only closes the side panel on initial load if the
    // viewport starts below the breakpoint. Height-only changes (soft keyboard)
    // are handled separately above and won't trigger a close here.
    if (window.innerWidth < SIDE_PANEL_BREAKPOINT_PX) {
      dispatch(setActiveSidePanel(null));
    }

    return () => {
      debouncedDispatchWidth.cancel();
      resizeObserver.disconnect();
    };
  }, [adjustScreenSize, debouncedDispatchWidth, dispatch]);

  useEffect(() => {
    const md = new MobileDetect(window.navigator.userAgent);

    const isIpad = /Macintosh/i.test(window.navigator.userAgent) && navigator.maxTouchPoints > 1;

    const classes: string[] = [];
    const isMobileSdk = Boolean(
      (window as Window & { __PNM_MOBILE_SDK__?: boolean }).__PNM_MOBILE_SDK__,
    );
    const isSmallDevice = Boolean(isIpad || md.tablet() || md.mobile() || isMobileSdk);
    isSmallDeviceRef.current = isSmallDevice;

    const os = md.os();
    let osClass = '';
    if (os === 'AndroidOS') {
      osClass = 'is-android';
    } else if (os === 'iOS' || os === 'iPadOS' || (!os && isIpad)) {
      osClass = 'is-ios';
    }
    osClassRef.current = osClass;

    if (isSmallDevice) {
      const initialType = resolveSmallDeviceType(window.innerWidth, window.innerHeight);
      dispatch(updateUserDeviceType(initialType));
      classes.push(initialType === UserDeviceType.TABLET ? 'is-tablet' : 'is-mobile');
    } else {
      classes.push('is-pc');
    }

    if (osClass) {
      classes.push(osClass);
    }

    setDeviceClass(classes.join(' '));

    if (isSmallDevice) {
      if (!noSleepRef.current) {
        noSleepRef.current = new NoSleep();
      }

      void noSleepRef.current.enable();
    }

    const onCapabilitiesChanged = () => {
      if (isSmallDeviceRef.current) return;
      const injected = Boolean(
        (window as Window & { __PNM_MOBILE_SDK__?: boolean }).__PNM_MOBILE_SDK__,
      );
      if (!injected) return;
      isSmallDeviceRef.current = true;
      const nextType = resolveSmallDeviceType(window.innerWidth, window.innerHeight);
      if (store.getState().session.userDeviceType !== nextType) {
        dispatch(updateUserDeviceType(nextType));
      }
      const typeClass = nextType === UserDeviceType.TABLET ? 'is-tablet' : 'is-mobile';
      setDeviceClass(osClassRef.current ? `${typeClass} ${osClassRef.current}` : typeClass);
    };

    window.addEventListener(NATIVE_CAPABILITIES_EVENT, onCapabilitiesChanged);

    return () => {
      window.removeEventListener(NATIVE_CAPABILITIES_EVENT, onCapabilitiesChanged);
      noSleepRef.current?.disable();
    };
  }, [dispatch]);

  const lastOrientationRef = useRef<'portrait' | 'landscape' | null>(null);

  useEffect(() => {
    const mediaQueryList = window.matchMedia('(orientation: portrait)');

    const applyOrientation = (isPortrait: boolean) => {
      const nextOrientation = isPortrait ? 'portrait' : 'landscape';
      if (lastOrientationRef.current === nextOrientation) {
        return;
      }
      lastOrientationRef.current = nextOrientation;

      setOrientationClass(`${nextOrientation}-device`);
      dispatch(updateDeviceOrientation(nextOrientation));
      adjustScreenSize();
    };

    const syncOrientation = () => {
      // Fallback to viewport aspect ratio for mobile WebViews where matchMedia may lag.
      const isPortrait =
        window.innerHeight !== window.innerWidth
          ? window.innerHeight > window.innerWidth
          : mediaQueryList.matches;
      applyOrientation(isPortrait);
    };

    const handleMediaChange = (event: MediaQueryListEvent) => {
      applyOrientation(event.matches);
    };

    syncOrientation();

    mediaQueryList.addEventListener('change', handleMediaChange);
    window.addEventListener('orientationchange', syncOrientation);
    window.addEventListener('resize', syncOrientation);
    window.screen?.orientation?.addEventListener?.('change', syncOrientation);

    return () => {
      mediaQueryList.removeEventListener('change', handleMediaChange);
      window.removeEventListener('orientationchange', syncOrientation);
      window.removeEventListener('resize', syncOrientation);
      window.screen?.orientation?.removeEventListener?.('change', syncOrientation);
    };
  }, [dispatch, adjustScreenSize]);

  return {
    deviceClass,
    orientationClass,
    screenHeight,
  };
};

export default useWatchWindowSize;
