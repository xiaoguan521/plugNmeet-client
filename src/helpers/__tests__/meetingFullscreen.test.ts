import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  canUseMeetingFullscreen,
  dismissFullscreenPrompt,
  enterMeetingFullscreenFromPrompt,
  isFullscreenPromptVisible,
  isMeetingFullscreen,
  startMeetingFullscreen,
  subscribeFullscreenPrompt,
  subscribeMeetingFullscreen,
  toggleMeetingFullscreen,
} from '../meetingFullscreen';

const session = vi.hoisted(() => ({ userDeviceType: 'desktop', hybrid: false }));
vi.mock('../../store', () => ({ store: { getState: () => ({ session }) } }));
vi.mock('../nativeBridge/hybridMode', () => ({ isHybridMode: () => session.hybrid }));

function browser(permission = 'denied') {
  const win = { top: {} };
  win.top = win;
  const query = vi.fn().mockResolvedValue({ state: permission });
  const userActivation = { isActive: false };
  const nav = {
    userAgent: 'Chrome/130',
    userActivation,
    permissions: { query },
    maxTouchPoints: 0,
  };
  const request = vi.fn(async () => change(doc.documentElement));
  const exit = vi.fn(async () => change(null));
  class TestElement extends EventTarget {
    closest = vi.fn();
  }
  const doc = Object.assign(new TestElement(), {
    fullscreenEnabled: true,
    fullscreenElement: null as object | null,
    documentElement: { requestFullscreen: request },
    exitFullscreen: exit,
  });
  function change(element: object | null) {
    doc.fullscreenElement = element;
    doc.dispatchEvent(new Event('fullscreenchange'));
  }
  function click() {
    userActivation.isActive = true;
    doc.dispatchEvent(Object.defineProperty(new Event('click'), 'isTrusted', { value: true }));
    userActivation.isActive = false;
  }
  vi.stubGlobal('window', win);
  vi.stubGlobal('navigator', nav);
  vi.stubGlobal('document', doc);
  vi.stubGlobal('Element', TestElement);
  return { win, nav, doc, query, request, exit, change, click };
}

afterEach(() => {
  dismissFullscreenPrompt();
  vi.unstubAllGlobals();
  session.userDeviceType = 'desktop';
  session.hybrid = false;
});

describe('desktop meeting fullscreen', () => {
  it('enters with origin permission, updates the menu and respects manual exit', async () => {
    const { request, exit, click } = browser('granted');
    const onChange = vi.fn();
    const unsubscribe = subscribeMeetingFullscreen(onChange);
    const dispose = startMeetingFullscreen();
    await Promise.resolve();
    expect(request).toHaveBeenCalledWith({ navigationUI: 'hide' });
    expect(isMeetingFullscreen()).toBe(true);
    await toggleMeetingFullscreen();
    expect(isMeetingFullscreen()).toBe(false);
    click();
    expect(request).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledTimes(2);
    unsubscribe();
    await toggleMeetingFullscreen();
    dispose?.();
    expect(exit).toHaveBeenCalledTimes(2);
    expect(onChange).toHaveBeenCalledTimes(2);
  });

  it('uses one real click when permission queries are unsupported and respects browser exit', () => {
    const { doc, request, query, click, change } = browser();
    query.mockRejectedValue(new TypeError('Unsupported permission'));
    startMeetingFullscreen();
    doc.dispatchEvent(new Event('click'));
    expect(request).not.toHaveBeenCalled();
    click();
    expect(isMeetingFullscreen()).toBe(true);
    change(null);
    click();
    expect(request).toHaveBeenCalledTimes(1);
  });

  it('allows one click after an automatic rejection and does not keep retrying', async () => {
    const { request, click } = browser('granted');
    request.mockRejectedValue(new Error('Blocked'));
    startMeetingFullscreen();
    await Promise.resolve();
    await Promise.resolve();
    click();
    await Promise.resolve();
    expect(isFullscreenPromptVisible()).toBe(true);
    click();
    expect(request).toHaveBeenCalledTimes(2);
  });

  it('keeps the prompt available after a blocked first click until a manual retry succeeds', async () => {
    const { request, click } = browser();
    request.mockRejectedValueOnce(new Error('Blocked'));
    const dispose = startMeetingFullscreen();
    await Promise.resolve();
    click();
    await Promise.resolve();
    expect(isFullscreenPromptVisible()).toBe(true);
    click();
    expect(request).toHaveBeenCalledTimes(1);

    await enterMeetingFullscreenFromPrompt();
    expect(request).toHaveBeenCalledTimes(2);
    expect(isMeetingFullscreen()).toBe(true);
    expect(isFullscreenPromptVisible()).toBe(false);
    dispose?.();
  });

  it('reports a rejected prompt action and allows only explicit retries', async () => {
    const { request, click } = browser();
    request.mockRejectedValueOnce(new Error('Blocked'));
    startMeetingFullscreen();
    await Promise.resolve();
    await expect(enterMeetingFullscreenFromPrompt()).rejects.toThrow('Blocked');
    expect(isFullscreenPromptVisible()).toBe(true);
    click();
    expect(request).toHaveBeenCalledTimes(1);
    dismissFullscreenPrompt();
    expect(isFullscreenPromptVisible()).toBe(false);
    click();
    expect(request).toHaveBeenCalledTimes(1);
  });

  it('ignores permission granted after the user already attempted fullscreen', async () => {
    const { request, query, click } = browser();
    let grant!: () => void;
    query.mockReturnValueOnce(
      new Promise((resolve) => {
        grant = () => resolve({ state: 'granted' });
      }),
    );
    request.mockRejectedValueOnce(new Error('Blocked'));
    startMeetingFullscreen();
    click();
    await Promise.resolve();
    grant();
    await Promise.resolve();
    expect(request).toHaveBeenCalledTimes(1);
    expect(isFullscreenPromptVisible()).toBe(true);
  });

  it('does not restore the prompt when an in-flight request fails after leaving', async () => {
    const { request, click } = browser();
    request.mockRejectedValueOnce(new Error('Blocked'));
    const dispose = startMeetingFullscreen();
    click();
    dispose?.();
    await Promise.resolve();
    expect(isFullscreenPromptVisible()).toBe(false);
  });

  it('reserves activation for media controls and rechecks late SDK markers', () => {
    const { win, doc, click, request } = browser();
    startMeetingFullscreen();
    doc.closest.mockReturnValueOnce({ className: 'share-screen' });
    click();
    expect(doc.closest).toHaveBeenCalledWith(expect.stringContaining('.share-screen'));
    expect(request).not.toHaveBeenCalled();
    Object.assign(win, { __PNM_ELECTRON_SDK__: true });
    click();
    expect(request).not.toHaveBeenCalled();
  });

  it('cancels pending entry when the meeting ends or a media element takes fullscreen', async () => {
    const { click, request, exit, change } = browser('granted');
    const dispose = startMeetingFullscreen();
    dispose?.();
    await Promise.resolve();
    click();
    expect(request).not.toHaveBeenCalled();

    const cleanup = startMeetingFullscreen();
    change({ tagName: 'VIDEO' });
    await toggleMeetingFullscreen();
    expect(isMeetingFullscreen()).toBe(false);
    expect(exit).not.toHaveBeenCalled();
    change(null);
    click();
    expect(request).not.toHaveBeenCalled();
    cleanup?.();
  });

  it.each([
    'mobile',
    'tablet',
    'hybrid',
    'mobile SDK',
    'Electron SDK',
    'Electron UA',
    'iPad',
    'iframe',
    'disabled',
  ])('leaves %s untouched even with automatic permission', async (mode) => {
    const { win, nav, doc, query, request, click } = browser('granted');
    if (mode === 'mobile' || mode === 'tablet') session.userDeviceType = mode;
    if (mode === 'hybrid') session.hybrid = true;
    if (mode === 'mobile SDK') Object.assign(win, { __PNM_MOBILE_SDK__: true });
    if (mode === 'Electron SDK') Object.assign(win, { __PNM_ELECTRON_SDK__: true });
    if (mode === 'Electron UA') nav.userAgent += ' Electron/32.0';
    if (mode === 'iPad') Object.assign(nav, { userAgent: 'Macintosh', maxTouchPoints: 1 });
    if (mode === 'iframe') win.top = {};
    if (mode === 'disabled') doc.fullscreenEnabled = false;
    expect(canUseMeetingFullscreen()).toBe(false);
    startMeetingFullscreen();
    click();
    await toggleMeetingFullscreen();
    expect(query).not.toHaveBeenCalled();
    expect(request).not.toHaveBeenCalled();
  });

  it('shows the prompt banner when automatic fullscreen is unavailable and respects dismiss', async () => {
    const { request, click } = browser('denied');
    const onPromptChange = vi.fn();
    const unsub = subscribeFullscreenPrompt(onPromptChange);
    const dispose = startMeetingFullscreen();
    await Promise.resolve();
    expect(isFullscreenPromptVisible()).toBe(true);
    expect(onPromptChange).toHaveBeenCalledTimes(1);

    dismissFullscreenPrompt();
    expect(isFullscreenPromptVisible()).toBe(false);
    click();
    expect(request).not.toHaveBeenCalled();
    unsub();
    dispose?.();
  });

  it('enters fullscreen directly from the prompt button and hides the banner', async () => {
    const { request } = browser('denied');
    const dispose = startMeetingFullscreen();
    await Promise.resolve();
    expect(isFullscreenPromptVisible()).toBe(true);

    await enterMeetingFullscreenFromPrompt();
    expect(request).toHaveBeenCalledTimes(1);
    expect(isMeetingFullscreen()).toBe(true);
    expect(isFullscreenPromptVisible()).toBe(false);
    dispose?.();
  });
});
