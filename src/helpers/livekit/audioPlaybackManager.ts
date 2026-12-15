import { Room, RoomEvent } from 'livekit-client';

type BlockedListener = (blocked: boolean) => void;

const managedAudios = new Set<HTMLAudioElement>();
const listeners = new Set<BlockedListener>();

let activeRoom: Room | null = null;
let audioBlocked = false;
let gestureBound = false;
let unlocking = false;
let cleanupRoomBinding: (() => void) | null = null;

function notifyListeners() {
  for (const fn of listeners) {
    try {
      fn(audioBlocked);
    } catch {
      // ignore subscriber errors
    }
  }
}

function setBlocked(next: boolean) {
  if (audioBlocked === next) {
    return;
  }
  audioBlocked = next;
  if (next) {
    bindGestureUnlock();
  } else {
    unbindGestureUnlock();
  }
  notifyListeners();
}

const onUserGesture = () => {
  void unlockAudioPlayback();
};

function bindGestureUnlock() {
  if (gestureBound || typeof window === 'undefined') {
    return;
  }
  gestureBound = true;
  window.addEventListener('pointerdown', onUserGesture, { capture: true, passive: true });
  window.addEventListener('touchstart', onUserGesture, { capture: true, passive: true });
  window.addEventListener('keydown', onUserGesture, { capture: true, passive: true });
}

function unbindGestureUnlock() {
  if (!gestureBound || typeof window === 'undefined') {
    return;
  }
  gestureBound = false;
  window.removeEventListener('pointerdown', onUserGesture, { capture: true });
  window.removeEventListener('touchstart', onUserGesture, { capture: true });
  window.removeEventListener('keydown', onUserGesture, { capture: true });
}

function isAutoplayError(err: unknown): boolean {
  if (!err || typeof err !== 'object') {
    return false;
  }
  const name = (err as { name?: string }).name ?? '';
  const message = String((err as { message?: string }).message ?? '').toLowerCase();
  return (
    name === 'NotAllowedError' ||
    message.includes('notallowed') ||
    message.includes('user didn') ||
    message.includes('autoplay') ||
    message.includes('gesture')
  );
}

export function isAudioPlaybackBlocked(): boolean {
  return audioBlocked;
}

export function subscribeAudioPlaybackBlocked(listener: BlockedListener): () => void {
  listeners.add(listener);
  listener(audioBlocked);
  return () => {
    listeners.delete(listener);
  };
}

export function registerManagedAudio(el: HTMLAudioElement): () => void {
  managedAudios.add(el);
  return () => {
    managedAudios.delete(el);
  };
}

export async function tryPlayAudioElement(el: HTMLAudioElement | null): Promise<boolean> {
  if (!el || !el.srcObject) {
    return true;
  }
  try {
    if (el.paused) {
      await el.play();
    }
    return true;
  } catch (err) {
    if (isAutoplayError(err)) {
      setBlocked(true);
    }
    return false;
  }
}

export async function resumeAllManagedAudios(): Promise<boolean> {
  let allPlaying = true;
  for (const el of managedAudios) {
    if (!el.srcObject || el.muted) {
      continue;
    }
    const ok = await tryPlayAudioElement(el);
    if (!ok) {
      allPlaying = false;
    }
  }
  return allPlaying;
}

export async function unlockAudioPlayback(): Promise<boolean> {
  if (unlocking) {
    return !audioBlocked;
  }
  unlocking = true;
  try {
    if (activeRoom && !activeRoom.canPlaybackAudio) {
      try {
        await activeRoom.startAudio();
      } catch (err) {
        if (isAutoplayError(err)) {
          setBlocked(true);
          return false;
        }
      }
    }
    const ok = await resumeAllManagedAudios();
    const roomOk = !activeRoom || activeRoom.canPlaybackAudio;
    if (ok && roomOk) {
      setBlocked(false);
      return true;
    }
    if (!roomOk) {
      setBlocked(true);
    }
    return false;
  } finally {
    unlocking = false;
  }
}

export function bindRoomAudioPlayback(room: Room): () => void {
  cleanupRoomBinding?.();
  activeRoom = room;

  const syncRoomStatus = () => {
    if (!room.canPlaybackAudio) {
      setBlocked(true);
    } else {
      void resumeAllManagedAudios().then((ok) => {
        if (ok && room.canPlaybackAudio) {
          setBlocked(false);
        }
      });
    }
  };

  const onPlaybackStatusChanged = () => {
    syncRoomStatus();
  };

  const onReconnected = () => {
    void resumeAllManagedAudios();
  };

  const onVisibilityChange = () => {
    if (typeof document !== 'undefined' && !document.hidden) {
      void resumeAllManagedAudios();
    }
  };

  const onDeviceChange = () => {
    void resumeAllManagedAudios();
  };

  room.on(RoomEvent.AudioPlaybackStatusChanged, onPlaybackStatusChanged);
  room.on(RoomEvent.Connected, syncRoomStatus);
  room.on(RoomEvent.Reconnected, onReconnected);

  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', onVisibilityChange);
  }
  const mediaDevices = typeof navigator !== 'undefined' ? navigator.mediaDevices : undefined;
  mediaDevices?.addEventListener?.('devicechange', onDeviceChange);

  if (!room.canPlaybackAudio) {
    setBlocked(true);
  }

  const cleanup = () => {
    room.off(RoomEvent.AudioPlaybackStatusChanged, onPlaybackStatusChanged);
    room.off(RoomEvent.Connected, syncRoomStatus);
    room.off(RoomEvent.Reconnected, onReconnected);
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', onVisibilityChange);
    }
    mediaDevices?.removeEventListener?.('devicechange', onDeviceChange);
    if (activeRoom === room) {
      activeRoom = null;
      setBlocked(false);
    }
    cleanupRoomBinding = null;
  };
  cleanupRoomBinding = cleanup;
  return cleanup;
}
