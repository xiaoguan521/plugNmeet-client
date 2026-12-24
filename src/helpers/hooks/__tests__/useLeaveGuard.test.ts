import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  handleLeaveGuardBeforeUnload,
  isMeetingSdkWindow,
  requestCloseDesktopMeetingWindow,
  resetLeaveGuardSuppression,
  suppressLeaveGuard,
} from '../useLeaveGuard';

afterEach(() => {
  vi.unstubAllGlobals();
  resetLeaveGuardSuppression();
});

describe('useLeaveGuard', () => {
  it('calls preventDefault and sets returnValue when active', () => {
    const event = {
      preventDefault: vi.fn(),
      returnValue: undefined as unknown,
    } as unknown as BeforeUnloadEvent;

    handleLeaveGuardBeforeUnload(event);

    expect(event.preventDefault).toHaveBeenCalledTimes(1);
    expect(event.returnValue).toBe('');
  });

  it('does not block unload after suppressLeaveGuard is called', () => {
    suppressLeaveGuard();

    const event = {
      preventDefault: vi.fn(),
      returnValue: undefined as unknown,
    } as unknown as BeforeUnloadEvent;

    handleLeaveGuardBeforeUnload(event);

    expect(event.preventDefault).not.toHaveBeenCalled();
    expect(event.returnValue).toBeUndefined();
  });

  it('attempts to exit fullscreen and close a regular desktop browser tab when allowed', () => {
    const close = vi.fn();
    const exitFullscreen = vi.fn().mockResolvedValue(undefined);
    const win: Record<string, unknown> = { close };
    win.top = win;
    vi.stubGlobal('window', win);
    vi.stubGlobal('navigator', { userAgent: 'Chrome/130', maxTouchPoints: 0 });
    vi.stubGlobal('document', { fullscreenElement: {}, exitFullscreen });

    requestCloseDesktopMeetingWindow();

    expect(exitFullscreen).toHaveBeenCalledTimes(1);
    expect(close).toHaveBeenCalledTimes(1);
    expect(win.__PNM_ALLOW_WINDOW_CLOSE__).toBe(true);
  });

  it('skips browser tab auto-close when allowBrowserClose is false or on mobile browsers', () => {
    const close = vi.fn();
    const win: Record<string, unknown> = { close };
    win.top = win;
    vi.stubGlobal('window', win);
    vi.stubGlobal('navigator', { userAgent: 'Chrome/130', maxTouchPoints: 0 });

    requestCloseDesktopMeetingWindow({ allowBrowserClose: false });
    expect(close).not.toHaveBeenCalled();

    vi.stubGlobal('navigator', { userAgent: 'Mozilla/5.0 (iPhone; Mobile)', maxTouchPoints: 5 });
    requestCloseDesktopMeetingWindow();
    expect(close).not.toHaveBeenCalled();
  });

  it('still closes Electron SDK windows even when allowBrowserClose is false', () => {
    const close = vi.fn();
    const win: Record<string, unknown> = { close, __PNM_ELECTRON_SDK__: true };
    win.top = win;
    vi.stubGlobal('window', win);
    vi.stubGlobal('navigator', { userAgent: 'Electron/32.0', maxTouchPoints: 0 });

    requestCloseDesktopMeetingWindow({ allowBrowserClose: false });
    expect(close).toHaveBeenCalledTimes(1);
    expect(win.__PNM_ALLOW_WINDOW_CLOSE__).toBe(true);
  });

  it.each(['Android/HarmonyOS', 'iOS'])(
    'routes %s meeting closure through its native bridge',
    (platform) => {
      const close = vi.fn();
      const nativeClose = vi.fn();
      const win = {
        close,
        __PNM_MOBILE_SDK__: true,
        ...(platform === 'iOS'
          ? { webkit: { messageHandlers: { pnmCloseMeeting: { postMessage: nativeClose } } } }
          : { PnmNative: { closeMeeting: nativeClose } }),
      };
      vi.stubGlobal('window', win);

      expect(isMeetingSdkWindow(window)).toBe(true);
      requestCloseDesktopMeetingWindow();

      expect(nativeClose).toHaveBeenCalledTimes(1);
      expect(nativeClose.mock.calls[0]).toEqual(platform === 'iOS' ? ['close'] : []);
      expect(close).not.toHaveBeenCalled();
      expect(win).toHaveProperty('__PNM_ALLOW_WINDOW_CLOSE__', true);
    },
  );
});
