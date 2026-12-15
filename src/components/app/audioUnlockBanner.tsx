import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

import {
  isAudioPlaybackBlocked,
  subscribeAudioPlaybackBlocked,
  unlockAudioPlayback,
} from '../../helpers/livekit/audioPlaybackManager';
import { store } from '../../store';
import { isUserRecorder } from '../../helpers/utils';

const AudioUnlockBanner = () => {
  const { t } = useTranslation();
  const [blocked, setBlocked] = useState<boolean>(() => isAudioPlaybackBlocked());
  const isRecorder = isUserRecorder(store.getState().session.currentUser?.userId ?? '');

  useEffect(() => {
    if (isRecorder) {
      return;
    }
    return subscribeAudioPlaybackBlocked(setBlocked);
  }, [isRecorder]);

  if (isRecorder || !blocked) {
    return null;
  }

  return (
    <div className="fixed top-14 left-1/2 -translate-x-1/2 z-[70] max-w-[92vw]">
      <button
        type="button"
        onClick={() => void unlockAudioPlayback()}
        className="flex items-center gap-2 px-4 py-2 rounded-full bg-amber-500 hover:bg-amber-400 text-gray-950 font-medium text-xs sm:text-sm shadow-lg border border-amber-300/60 cursor-pointer transition-colors"
      >
        <span
          aria-hidden="true"
          className="inline-block w-2 h-2 rounded-full bg-gray-950 animate-pulse"
        />
        <span>
          {t('notifications.audio-autoplay-blocked', {
            defaultValue: '浏览器已拦截会议声音，点击此处或页面任意位置即可开启声音',
          })}
        </span>
      </button>
    </div>
  );
};

export default React.memo(AudioUnlockBanner);
