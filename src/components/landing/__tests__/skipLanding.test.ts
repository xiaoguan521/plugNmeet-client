import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../../helpers/utils', () => ({
  getConfigValue: <T>(key: string, defaultValue?: T, legacyKey?: string): T => {
    const win = (
      globalThis as unknown as {
        window?: Record<string, unknown> & { plugNmeetConfig?: Record<string, unknown> };
      }
    ).window;
    const val = win?.plugNmeetConfig?.[key];
    if (val !== undefined && val !== null) {
      return val as T;
    }
    if (legacyKey && win?.[legacyKey] !== undefined && win[legacyKey] !== null) {
      return win[legacyKey] as T;
    }
    return defaultValue as T;
  },
}));

import {
  consumeSkipLandingOnce,
  hasSkipLandingOnce,
  setSkipLandingOnce,
  shouldSkipLandingPage,
} from '../skipLandingOnce';

const createMemoryStorage = () => {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => {
      map.set(k, v);
    },
    removeItem: (k: string) => {
      map.delete(k);
    },
    clear: () => map.clear(),
  };
};

beforeEach(() => {
  (globalThis as { sessionStorage?: unknown }).sessionStorage = createMemoryStorage();
  (globalThis as { window?: unknown }).window = { plugNmeetConfig: {} };
});

afterEach(() => {
  delete (globalThis as { sessionStorage?: unknown }).sessionStorage;
  delete (globalThis as { window?: unknown }).window;
});

describe('skipLandingOnce', () => {
  it('sets, reads, and consumes the one-shot flag', () => {
    expect(hasSkipLandingOnce()).toBe(false);
    setSkipLandingOnce();
    expect(hasSkipLandingOnce()).toBe(true);
    expect(consumeSkipLandingOnce()).toBe(true);
    expect(hasSkipLandingOnce()).toBe(false);
    expect(consumeSkipLandingOnce()).toBe(false);
  });
});

describe('shouldSkipLandingPage', () => {
  it('returns false by default when config is off and no one-shot flag is set', () => {
    expect(shouldSkipLandingPage({})).toBe(false);
  });

  it('returns true when disableLandingPage is enabled in plugNmeetConfig', () => {
    (globalThis as { window?: unknown }).window = {
      plugNmeetConfig: { disableLandingPage: true },
    };
    expect(shouldSkipLandingPage({})).toBe(true);
  });

  it('supports legacy global DISABLE_LANDING_PAGE', () => {
    (globalThis as { window?: unknown }).window = {
      DISABLE_LANDING_PAGE: true,
    };
    expect(shouldSkipLandingPage({})).toBe(true);
  });

  it('skips once after setSkipLandingOnce even when disableLandingPage is false', () => {
    setSkipLandingOnce();
    expect(shouldSkipLandingPage({})).toBe(true);
    expect(shouldSkipLandingPage({})).toBe(false);
  });

  it('never skips for recorders or waiting-room users and still consumes stale one-shot flag', () => {
    (globalThis as { window?: unknown }).window = {
      plugNmeetConfig: { disableLandingPage: true },
    };

    setSkipLandingOnce();
    expect(shouldSkipLandingPage({ isRecorder: true })).toBe(false);
    expect(hasSkipLandingOnce()).toBe(false);

    setSkipLandingOnce();
    expect(shouldSkipLandingPage({ waitingRoomActive: true })).toBe(false);
    expect(hasSkipLandingOnce()).toBe(false);

    setSkipLandingOnce();
    expect(shouldSkipLandingPage({ waitForApproval: true })).toBe(false);
    expect(hasSkipLandingOnce()).toBe(false);
  });
});
