import { describe, expect, it, vi } from 'vitest';
import {
  isAudioPlaybackBlocked,
  registerManagedAudio,
  tryPlayAudioElement,
  unlockAudioPlayback,
} from '../audioPlaybackManager';

describe('audioPlaybackManager', () => {
  it('marks playback blocked on NotAllowedError and recovers via unlockAudioPlayback', async () => {
    let shouldBlock = true;
    const state = { paused: true };
    const fakeAudio = {
      srcObject: {},
      get paused() {
        return state.paused;
      },
      muted: false,
      play: vi.fn(async () => {
        if (shouldBlock) {
          const err = new Error('The request is not allowed by the user agent');
          err.name = 'NotAllowedError';
          throw err;
        }
        state.paused = false;
      }),
    } as unknown as HTMLAudioElement;

    const unregister = registerManagedAudio(fakeAudio);
    try {
      const first = await tryPlayAudioElement(fakeAudio);
      expect(first).toBe(false);
      expect(isAudioPlaybackBlocked()).toBe(true);

      shouldBlock = false;
      const unlocked = await unlockAudioPlayback();
      expect(unlocked).toBe(true);
      expect(isAudioPlaybackBlocked()).toBe(false);
      expect(fakeAudio.paused).toBe(false);
    } finally {
      unregister();
    }
  });
});
