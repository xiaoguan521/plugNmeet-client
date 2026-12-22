import { Camera } from '../../assets/Icons/Camera';
import { CameraOff } from '../../assets/Icons/CameraOff';
import { ChatIconSVG } from '../../assets/Icons/ChatIconSVG';
import { ShareScreenIconSVG } from '../../assets/Icons/ShareScreenIconSVG';
import { Microphone } from '../../assets/Icons/Microphone';
import { MicrophoneOff } from '../../assets/Icons/MicrophoneOff';
import { HandsIconSVG } from '../../assets/Icons/HandsIconSVG';
import { RotateScreenIconSVG } from '../../assets/Icons/RotateScreenIconSVG';

const existing = {
  mic: <Microphone classes="" />,
  muted: <MicrophoneOff classes="" />,
  camera: <Camera classes="" />,
  cameraOff: <CameraOff classes="" />,
  chat: <ChatIconSVG />,
  hand: <HandsIconSVG classes="" />,
  rotate: <RotateScreenIconSVG />,
  share: <ShareScreenIconSVG classes="" />,
};

const paths = {
  more: 'M4 12h.1M12 12h.1M20 12h.1',
  sound: 'M2 11v3m4-8v12m6-16v20m6-15v10m4-7v4',
  headset:
    'M3 15v-3a9 9 0 0 1 18 0v3M3 15a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM21 15a2 2 0 0 0-2-2h-2a2 2 0 0 0-2 2v4a2 2 0 0 0 2 2h2a2 2 0 0 0 2-2z',
  flip: 'M11 19H5a3 3 0 0 1-3-3V8a3 3 0 0 1 3-3h4m4 0h6a3 3 0 0 1 3 3v8a3 3 0 0 1-3 3h-4M6 2l3 3-3 3m12 8-3 3 3 3M15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z',
  close: 'M6 6l12 12M6 18 18 6',
  minimize: 'M4 14h6v6M20 10h-6V4M14 10l7-7M3 21l7-7',
  arrow: 'm9 5 7 7-7 7',
  down: 'm5 9 7 7 7-7',
  signal: 'M3 20v-2m5 2v-7m5 7V9m5 11V4',
  phone: 'M7 2h10q2 0 2 2v16q0 2-2 2H7q-2 0-2-2V4q0-2 2-2ZM12 18h.1',
  speaker: 'M3 8h4l5-4v16l-5-4H3zM16 8q4 4 0 8m3-11q6 7 0 14',
  check: 'm5 12 4.5 4.5L19 7',
  preview: 'M2 12Q12-4 22 12 12 28 2 12ZM15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z',
  hide: 'M3 3l18 18M6 7q-2 1-4 5 5 9 14 7m-6-14q7-1 12 7l-3 4m-9-6a3 3 0 0 0 4 4',
  pause: 'M5 4h5v16H5zM15 4h5v16h-5z',
  play: 'M5 4q0-2 2-1l14 9-14 9q-2 1-2-1z',
  stop: 'M6 4h12q2 0 2 2v12q0 2-2 2H6q-2 0-2-2V6q0-2 2-2Z',
  record: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM14 12a2 2 0 1 1-4 0 2 2 0 1 1 4 0Z',
  lock: 'M5 10h14q2 0 2 2v8q0 2-2 2H5q-2 0-2-2v-8q0-2 2-2Zm2 0V7a5 5 0 0 1 10 0v3m-5 5v2',
  bell: 'M3 17q3-3 3-9a6 6 0 0 1 12 0q0 6 3 9H3Zm7 4q2 2 4 0',
  layout: 'M5 3h14q2 0 2 2v14q0 2-2 2H5q-2 0-2-2V5q0-2 2-2ZM3 9h18M9 9v12',
  settings:
    'M3 7h2m6 0h10M3 17h10m6 0h2M11 7a3 3 0 1 1-6 0 3 3 0 1 1 6 0Zm8 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z',
  export: 'M12 3v12m-5-5 5 5 5-5M3 15v4q0 2 2 2h14q2 0 2-2v-4',
  keys: 'M3 5h18q1 0 1 1v12q0 1-1 1H3q-1 0-1-1V6q0-1 1-1ZM6 9h.1m4 0h.1m4 0h.1m4 0h.1M6 12h.1m4 0h.1m4 0h.1m4 0h.1M8 15h8',
  invite:
    'M14 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM3 21v-2a5 5 0 0 1 5-5h4a5 5 0 0 1 5 5v2M19 6v6m-3-3h6',
};
export type Glyph = keyof typeof paths | keyof typeof existing;
export function Icon({ name }: { name: Glyph }) {
  return (
    <span aria-hidden="true" className="mm-icon">
      {name in existing ? (
        existing[name as keyof typeof existing]
      ) : (
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={name === 'more' ? 3.6 : name === 'signal' ? 3 : 1.8}
        >
          <path d={paths[name as keyof typeof paths]} />
        </svg>
      )}
    </span>
  );
}
