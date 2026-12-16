import { describe, expect, it } from 'vitest';
import type { LocalTrackPublication } from 'livekit-client';
import type { IVisibleParticipantInfo } from '../../../store/slices/interfaces/participant';
import { duration, lensName, meetingLayout, nextCamera } from '../model';
import { live, pauseShare, resumeShare, setMuted } from '../shareMedia';

const person = (userId: string, waitForApproval = false) =>
  ({ userId, waitForApproval }) as IVisibleParticipantInfo;

describe('mobile stage', () => {
  const [me, first, second, third] = ['me', 'a', 'b', 'c'].map((id) => person(id));
  const people = [me, person('waiting', true), first, second, third];
  it('keeps self on the right, pin in the main view and the current speaker visible', () => {
    const layout = meetingLayout(people, 'me', ['waiting', 'c'], 'b');
    expect(layout.present).toEqual([me, first, second, third]);
    expect(layout.main).toBe(second);
    expect(layout.strip).toEqual([third, second, me]);
  });
  it('discards vanished or waiting pins and chooses speaker, recent, then another member', () => {
    expect(meetingLayout(people, 'me', ['b'], 'gone', 'c').main).toBe(second);
    expect(meetingLayout(people, 'me', [], 'waiting', 'c').main).toBe(third);
    expect(meetingLayout(people, 'me', []).main).toBe(first);
  });
  it('does not duplicate self or invent people in a small meeting', () => {
    expect(meetingLayout([me], 'me', [])).toEqual({ present: [me], main: me, strip: [me] });
    expect(meetingLayout([me, first], 'me', ['me']).strip).toEqual([first, me]);
    expect(meetingLayout([], 'me', []).main).toBeUndefined();
  });
  it('shows the hours in a meeting clock and longer shares', () => {
    expect(duration(-3, true)).toBe('00:00:00');
    expect(duration(125.9)).toBe('02:05');
    expect(duration(3600)).toBe('01:00:00');
  });
});

describe('camera selection', () => {
  const devices = ['Front', '前置广角', 'Rear'].map((label, i) => ({ deviceId: String(i), label }));
  it('prefers facing mode to text and skips additional front lenses', () => {
    expect(lensName('user', 'Rear')).toBe('前置');
    expect(nextCamera(devices, '0', '前置')).toBe(devices[2]);
    expect(nextCamera(devices, '2', '后置')).toBe(devices[0]);
  });
  it('does not promise a flip for a single or unidentified device', () => {
    expect(nextCamera(devices.slice(0, 1), '0', '前置')).toBeUndefined();
    expect(nextCamera(devices, '', '')).toBeUndefined();
    expect(lensName(undefined, 'USB camera')).toBe('');
  });
});

describe('screen track state', () => {
  const order: string[] = [];
  function publication(name: string, muted = false, fail = false) {
    const pub = {
      track: { mediaStreamTrack: { readyState: 'live' } },
      isMuted: muted,
      async mute() {
        order.push(name + '-');
        if (!fail) pub.isMuted = true;
      },
      async unmute() {
        order.push(name + '+');
        if (!fail) pub.isMuted = false;
      },
    };
    return pub as unknown as LocalTrackPublication;
  }
  it('mutes shared audio first and resumes video first without republishing', async () => {
    const video = publication('video'),
      sound = publication('app');
    order.length = 0;
    const restore = await pauseShare(video, sound);
    expect(restore).toBe(true);
    expect(video.isMuted && sound.isMuted).toBe(true);
    expect(await resumeShare(video, sound, restore)).toBe(true);
    expect(order).toEqual(['app-', 'video-', 'video+', 'app+']);
  });
  it('keeps a previously silent share silent, including video-only capture', async () => {
    const video = publication('video'),
      sound = publication('app', true);
    for (const audio of [undefined, sound]) {
      const restore = await pauseShare(video, audio);
      expect(restore).toBe(false);
      expect(await resumeShare(video, audio, restore)).toBe(true);
      expect(sound.isMuted).toBe(true);
    }
  });
  it('leaves video live on sound failure and restores sound on video failure', async () => {
    const video = publication('video'),
      sound = publication('app');
    await expect(pauseShare(video, publication('app', false, true))).rejects.toThrow();
    expect(video.isMuted).toBe(false);
    await expect(pauseShare(publication('video', false, true), sound)).rejects.toThrow();
    expect(sound.isMuted).toBe(false);
  });
  it('reports audio loss separately from a successful resume', async () => {
    const video = publication('video', true);
    expect(await resumeShare(video, undefined, true)).toBe(false);
    expect(video.isMuted).toBe(false);
    expect(await resumeShare(video, publication('app', true, true), true)).toBe(false);
  });
  it('rejects resuming an ended capture', async () => {
    const ended = { track: { mediaStreamTrack: { readyState: 'ended' } } } as LocalTrackPublication;
    expect(live(ended)).toBe(false);
    await expect(setMuted(ended, false)).rejects.toThrow('共享源已失效');
  });
});
