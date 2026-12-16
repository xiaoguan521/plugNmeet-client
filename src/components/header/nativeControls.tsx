import React from 'react';

import {
  isHybridMode,
  sendNativeControl,
  useNativeControlsState,
} from '../../helpers/nativeBridge';

/**
 * Compact header icon buttons for native mobile SDK controls
 * (audio route picker, front/back camera flip, screen-share app audio toggle).
 * Replaces the old floating native overlay pill so all meeting UI stays unified in web.
 */
const NativeHeaderControls = () => {
  const controls = useNativeControlsState();

  if (!isHybridMode() || !controls.connected) {
    return null;
  }

  const audioTitle = `切换音频输出（当前：${controls.audioRouteLabel}）`;
  const cameraTitle = controls.cameraIsFront ? '切换后置摄像头' : '切换前置摄像头';
  const screenAudioTitle = controls.screenAudioEnabled
    ? '应用声已开启（点击关闭）'
    : '应用声已关闭（点击开启）';

  return (
    <div className="flex items-center gap-1 shrink-0">
      <button
        type="button"
        onClick={() => sendNativeControl('SWITCH_AUDIO_ROUTE')}
        aria-label={audioTitle}
        title={audioTitle}
        className="relative shrink-0 w-7 h-7 flex items-center justify-center rounded-lg cursor-pointer transition-colors text-gray-700 dark:text-gray-200 hover:bg-Gray-100 dark:hover:bg-white/10 focus-ring"
      >
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.9"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="w-4 h-4"
        >
          <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
          <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
          <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
        </svg>
      </button>

      {controls.cameraActive && (
        <button
          type="button"
          onClick={() => sendNativeControl('SWITCH_CAMERA')}
          aria-label={cameraTitle}
          title={cameraTitle}
          className="relative shrink-0 w-7 h-7 flex items-center justify-center rounded-lg cursor-pointer transition-colors text-gray-700 dark:text-gray-200 hover:bg-Gray-100 dark:hover:bg-white/10 focus-ring"
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.9"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="w-4 h-4"
          >
            <path d="M11 19H4a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h5" />
            <path d="M13 5h7a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2h-5" />
            <circle cx="12" cy="12" r="3" />
            <path d="m18 22-3-3 3-3" />
            <path d="m6 2 3 3-3 3" />
          </svg>
        </button>
      )}

      {controls.screenShareActive && controls.screenAudioAvailable && (
        <button
          type="button"
          onClick={() => sendNativeControl('TOGGLE_SCREEN_AUDIO')}
          aria-label={screenAudioTitle}
          title={screenAudioTitle}
          className={`relative shrink-0 w-7 h-7 flex items-center justify-center rounded-lg cursor-pointer transition-colors hover:bg-Gray-100 dark:hover:bg-white/10 focus-ring ${
            controls.screenAudioEnabled
              ? 'text-[#28C76F] bg-[#28C76F]/15'
              : 'text-gray-500 dark:text-gray-400'
          }`}
        >
          {controls.screenAudioEnabled ? (
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.9"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="w-4 h-4"
            >
              <path d="M9 18V5l12-2v13" />
              <circle cx="6" cy="18" r="3" />
              <circle cx="18" cy="16" r="3" />
            </svg>
          ) : (
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.9"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="w-4 h-4"
            >
              <path d="M9 18V5l12-2v13" />
              <circle cx="6" cy="18" r="3" />
              <circle cx="18" cy="16" r="3" />
              <line x1="2" y1="2" x2="22" y2="22" />
            </svg>
          )}
        </button>
      )}
    </div>
  );
};

export default NativeHeaderControls;
