import React, { useEffect, useState, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';

import {
  dismissFullscreenPrompt,
  enterMeetingFullscreenFromPrompt,
  isFullscreenPromptVisible,
  subscribeFullscreenPrompt,
} from '../../helpers/meetingFullscreen';
import {
  isAudioPlaybackBlocked,
  subscribeAudioPlaybackBlocked,
} from '../../helpers/livekit/audioPlaybackManager';
import { store, useAppDispatch } from '../../store';
import { addUserNotification } from '../../store/slices/roomSettingsSlice';
import { isUserRecorder } from '../../helpers/utils';

const FullscreenPromptBanner = () => {
  const { t } = useTranslation();
  const dispatch = useAppDispatch();
  const visible = useSyncExternalStore(subscribeFullscreenPrompt, isFullscreenPromptVisible);
  const [audioBlocked, setAudioBlocked] = useState<boolean>(() => isAudioPlaybackBlocked());
  const isRecorder = isUserRecorder(store.getState().session.currentUser?.userId ?? '');

  useEffect(() => {
    if (isRecorder) {
      return;
    }
    return subscribeAudioPlaybackBlocked(setAudioBlocked);
  }, [isRecorder]);

  // Let AudioUnlockBanner take priority so two top pills never overlap.
  if (isRecorder || !visible || audioBlocked) {
    return null;
  }

  const handleEnter = () => {
    void enterMeetingFullscreenFromPrompt().catch(() => {
      dispatch(
        addUserNotification({
          message: t('header.menus.fullscreen-failed'),
          typeOption: 'warning',
        }),
      );
    });
  };

  return (
    <div className="fullscreen-prompt-banner pointer-events-auto w-fit max-w-[92%] mx-auto mb-1">
      <div className="flex items-center gap-1.5 pl-3.5 pr-1.5 py-1.5 rounded-full bg-Gray-900/90 dark:bg-dark-secondary2/95 text-white text-xs sm:text-sm shadow-lg border border-white/15 backdrop-blur-md">
        <button
          type="button"
          onClick={handleEnter}
          className="flex items-center gap-2 font-medium hover:text-Blue2-300 cursor-pointer transition-colors"
        >
          <i className="pnm-fullscreen text-Blue2-400 text-sm" aria-hidden="true" />
          <span>
            {t('header.menus.fullscreen-prompt', {
              defaultValue: '点击进入全屏会议模式',
            })}
          </span>
        </button>
        <button
          type="button"
          onClick={dismissFullscreenPrompt}
          aria-label={t('close', { defaultValue: '关闭' })}
          className="w-6 h-6 inline-flex items-center justify-center rounded-full text-white/70 hover:text-white hover:bg-white/10 cursor-pointer transition-colors"
        >
          <svg
            viewBox="0 0 16 16"
            fill="none"
            className="w-3.5 h-3.5"
            stroke="currentColor"
            strokeWidth="1.8"
          >
            <path d="M4 4l8 8M12 4l-8 8" strokeLinecap="round" />
          </svg>
        </button>
      </div>
    </div>
  );
};

export default React.memo(FullscreenPromptBanner);
