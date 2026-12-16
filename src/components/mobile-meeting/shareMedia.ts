import type { LocalTrackPublication } from 'livekit-client';

export function live(pub?: LocalTrackPublication) {
  return pub?.track?.mediaStreamTrack.readyState === 'live';
}

export async function setMuted(pub: LocalTrackPublication, muted: boolean) {
  if (!live(pub)) throw new Error('共享源已失效');
  if (muted) await pub.mute();
  else await pub.unmute();
  if (!live(pub) || pub.isMuted !== muted) throw new Error('未确认共享轨道状态');
}

// Mute the audio first so that a paused slide never claims silence while
// capture is still being sent. Resume video first and report partial failure.
export async function pauseShare(video: LocalTrackPublication, audio?: LocalTrackPublication) {
  const restoreSound = live(audio) && !audio?.isMuted;
  if (restoreSound && audio) await setMuted(audio, true);
  try {
    await setMuted(video, true);
  } catch (error) {
    if (live(video) && !video.isMuted && restoreSound && audio) await setMuted(audio, false);
    throw error;
  }
  return restoreSound;
}

export async function resumeShare(
  video: LocalTrackPublication,
  audio: LocalTrackPublication | undefined,
  restoreSound: boolean,
) {
  await setMuted(video, false);
  if (!restoreSound) return true;
  if (!audio) return false;
  try {
    await setMuted(audio, false);
    return true;
  } catch {
    return false;
  }
}
