import { useSyncExternalStore } from 'react';

export type NativeControlCommand =
  | 'SWITCH_AUDIO_ROUTE'
  | 'SWITCH_CAMERA'
  | 'TOGGLE_SCREEN_AUDIO'
  | 'MINIMIZE_MEETING';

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
export const NATIVE_CAPABILITIES_EVENT = 'pnm:native-capabilities-changed';

type NativeCapabilitiesWindow = Window & {
  __PNM_MOBILE_SDK__?: boolean;
  __PNM_SUPPORTS_MINIMIZE__?: boolean;
};

let currentControlsState: NativeControlsState = DEFAULT_STATE;
const listeners = new Set<() => void>();
const capabilityListeners = new Set<() => void>();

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
  window.addEventListener(NATIVE_CAPABILITIES_EVENT, () => {
    capabilityListeners.forEach((listener) => listener());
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

function subscribeCapabilities(listener: () => void): () => void {
  capabilityListeners.add(listener);
  return () => {
    capabilityListeners.delete(listener);
  };
}

function getSupportsMinimizeSnapshot(): boolean {
  if (typeof window === 'undefined') {
    return false;
  }
  return Boolean((window as NativeCapabilitiesWindow).__PNM_SUPPORTS_MINIMIZE__);
}

export function useSupportsNativeMinimize(): boolean {
  return useSyncExternalStore(subscribeCapabilities, getSupportsMinimizeSnapshot, () => false);
}

function getIsNativeMobileSdkSnapshot(): boolean {
  if (typeof window === 'undefined') {
    return false;
  }
  return Boolean((window as NativeCapabilitiesWindow).__PNM_MOBILE_SDK__);
}

export function useIsNativeMobileSdk(): boolean {
  return useSyncExternalStore(subscribeCapabilities, getIsNativeMobileSdkSnapshot, () => false);
}
