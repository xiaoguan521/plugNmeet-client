import { useSyncExternalStore } from 'react';

export type NativeControlCommand = 'SWITCH_AUDIO_ROUTE' | 'SWITCH_CAMERA' | 'TOGGLE_SCREEN_AUDIO';

export interface NativeControlsState {
  connected: boolean;
  audioRouteLabel: string;
  cameraActive: boolean;
  cameraIsFront: boolean;
  screenShareActive: boolean;
  screenAudioAvailable: boolean;
  screenAudioEnabled: boolean;
}

const DEFAULT_STATE: NativeControlsState = {
  connected: false,
  audioRouteLabel: '扬声器',
  cameraActive: false,
  cameraIsFront: true,
  screenShareActive: false,
  screenAudioAvailable: false,
  screenAudioEnabled: false,
};

export const NATIVE_CONTROLS_STATE_EVENT = 'pnm:native-controls-state';

let currentControlsState: NativeControlsState = DEFAULT_STATE;
const listeners = new Set<() => void>();

// Register a module-level listener early so native state pushed before <Header /> mounts is never lost.
if (typeof window !== 'undefined') {
  window.addEventListener(NATIVE_CONTROLS_STATE_EVENT, (event: Event) => {
    const detail = (event as CustomEvent<Partial<NativeControlsState>>).detail;
    if (!detail || typeof detail !== 'object') {
      return;
    }
    currentControlsState = {
      ...currentControlsState,
      ...detail,
    };
    listeners.forEach((listener) => listener());
  });
}

export function sendNativeControl(cmd: NativeControlCommand): void {
  const payload = JSON.stringify({
    type: 'PNM_NATIVE_CONTROL',
    cmd,
  });

  if (window.ReactNativeWebView?.postMessage) {
    // oxlint-disable-next-line unicorn/require-post-message-target-origin
    window.ReactNativeWebView.postMessage(payload);
    return;
  }
  const wkHandler = window.webkit?.messageHandlers?.pnmNativeBridge;
  if (wkHandler?.postMessage) {
    // oxlint-disable-next-line unicorn/require-post-message-target-origin
    wkHandler.postMessage(payload);
    return;
  }
  if (window.PnmNative?.postMessage) {
    // oxlint-disable-next-line unicorn/require-post-message-target-origin
    window.PnmNative.postMessage(payload);
  }
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getSnapshot(): NativeControlsState {
  return currentControlsState;
}

export function useNativeControlsState(): NativeControlsState {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}
