import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { ConnectionState, RoomEvent } from 'livekit-client';
import { getMediaServerConnRoom } from '../../helpers/livekit/utils';
import { useAppDispatch, useAppSelector } from '../../store';
import { setActiveSidePanel } from '../../store/slices/bottomIconsActivitySlice';
import { useMobileOrientationToggle } from '../../helpers/hooks/useMobileOrientation';
import type { Devices } from './devices';

type Panel =
  | 'more'
  | 'video'
  | 'audio'
  | 'layout'
  | 'alerts'
  | 'details'
  | 'share'
  | 'leave'
  | 'end'
  | 'stopRecording'
  | 'member'
  | 'invite'
  | 'export';
interface MeetingUI {
  devices: Devices;
  panel?: Panel;
  show: (panel: Panel) => void;
  back: () => void;
  close: () => void;
  online: boolean;
  gallery: boolean;
  setGallery: (value: boolean) => void;
  drafts: Map<string, string>;
  setRecording: (active: boolean) => void;
  recording: boolean;
}
export const MobileContext = createContext<MeetingUI | null>(null);
export function useMeeting() {
  return useContext(MobileContext)!;
}

export function useMeetingUI(devices: Devices): MeetingUI {
  const room = getMediaServerConnRoom();
  const dispatch = useAppDispatch();
  const [gallery, setGallery] = useState(false);
  const [recording, setRecording] = useState(false);
  const [stack, setStack] = useState<Panel[]>([]);
  const [connected, setConnected] = useState(room.state === ConnectionState.Connected);
  const nats = useAppSelector((s) => s.roomSettings.isNatsServerConnected);
  const side = useAppSelector((s) => s.bottomIconsActivity.activeSidePanel);
  const breakout = useAppSelector((s) => s.session.currentRoom.metadata?.isBreakoutRoom);
  const { isForcedLandscape, exitForcedLandscape } = useMobileOrientationToggle();
  const drafts = useRef(new Map<string, string>());
  const panel = stack[stack.length - 1];
  const close = () => setStack([]);
  const back = () => setStack((prev) => prev.slice(0, -1));
  const show = (next: Panel) =>
    setStack((prev) => (prev[prev.length - 1] === next ? prev : [...prev, next]));

  useEffect(() => {
    if (side) setStack([]);
  }, [side]);
  useEffect(() => {
    const sync = () => setConnected(room.state === ConnectionState.Connected);
    sync();
    room.on(RoomEvent.ConnectionStateChanged, sync);
    document.addEventListener('visibilitychange', sync);
    return () => {
      room.off(RoomEvent.ConnectionStateChanged, sync);
      document.removeEventListener('visibilitychange', sync);
    };
  }, [room]);

  // One history entry for the lifetime of the meeting. Native back and browser
  // back follow the same order and never directly leave the session.
  const onBack = useRef<() => void>(() => {});
  onBack.current = () => {
    const field = document.activeElement;
    if (field instanceof HTMLElement && field.matches('textarea,input,[contenteditable=true]')) {
      field.blur();
      return;
    }
    if (document.documentElement.classList.contains('mm-share-fullscreen')) {
      window.dispatchEvent(new CustomEvent('pnm:exit-share-fullscreen'));
      return;
    }
    if (document.fullscreenElement && document.fullscreenElement !== document.documentElement) {
      void document.exitFullscreen();
      return;
    }
    const popup = document.querySelector<HTMLElement>(
      '[role=menu][data-open], [data-headlessui-state~="open"][id^=headlessui-popover-panel]',
    );
    if (popup) {
      (field ?? popup).dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }),
      );
      return;
    }
    const modal = [...document.querySelectorAll<HTMLElement>('[role=dialog]:not(.mm-overlay)')]
      .reverse()
      .find((el) => el.getClientRects().length);
    if (modal) {
      modal.querySelector<HTMLButtonElement>('button[aria-label="Close"]')?.click();
      return;
    }
    if (side) dispatch(setActiveSidePanel(null));
    else if (panel) back();
    else if (isForcedLandscape) void exitForcedLandscape();
    else if (!breakout) show('leave');
  };
  useEffect(() => {
    const guard = () => {
      try {
        if (!history.state?.pnmMobile) history.pushState({ ...history.state, pnmMobile: true }, '');
      } catch {
        /* A sandboxed WebView may not expose history. */
      }
    };
    const pop = () => {
      guard();
      onBack.current();
    };
    const requestClose = (event: Event) => {
      event.preventDefault();
      event.stopImmediatePropagation();
      onBack.current();
    };
    guard();
    window.addEventListener('popstate', pop);
    window.addEventListener('pnm:request-close', requestClose, true);
    return () => {
      window.removeEventListener('popstate', pop);
      window.removeEventListener('pnm:request-close', requestClose, true);
    };
  }, []);
  return {
    devices,
    panel,
    show,
    back,
    close,
    online: connected && nats && (!devices.hybrid || devices.available),
    gallery,
    setGallery,
    drafts: drafts.current,
    recording,
    setRecording,
  };
}
