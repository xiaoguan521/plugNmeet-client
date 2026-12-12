import React, { useMemo } from 'react';
import { useTranslation } from 'react-i18next';

import { store } from '../../store';
import { APP_LAYOUT_CLASSES } from '../../helpers/dimensions';
import { useHybridLockForwarder } from '../../helpers/nativeBridge';

import WebcamIcon from './icons/webcam';
import MicrophoneIcon from './icons/microphone';
import ChatIcon from './icons/chat';
import ParticipantIcon from './icons/participant';
import InviteIcon from './icons/invite';
import ReactionsIcon from './icons/reactions';
import ScreenshareIcon from './icons/screenshare';
import MenusIcon from './icons/menus';
import SharedNotePadIcon from './icons/sharedNotePad';
import WhiteboardIcon from './icons/whiteboard';
import EndMeetingButton from './icons/endMeeting';
import RecordingIcon from './icons/recording';
import PollsIcon from './icons/polls';
import BreakoutRoomsIcon from './icons/breakoutRooms';

const Footer = () => {
  const { t } = useTranslation();

  const { isAdmin, isRecorder, allowChat } = useMemo(() => {
    const { currentRoom, currentUser } = store.getState().session;
    return {
      isAdmin: !!currentUser?.metadata?.isAdmin,
      isRecorder: !!currentUser?.isRecorder,
      allowChat: !!currentRoom.metadata?.roomFeatures?.chatFeatures?.isAllow,
    };
  }, []);

  // forwards lock-settings changes to the native host (hybrid mode only)
  useHybridLockForwarder();

  return (
    <footer
      id="main-footer"
      aria-label={t('footer.aria-label').toString()}
      className={`px-2 md:px-5 pb-[env(safe-area-inset-bottom)] flex items-center justify-between bg-white dark:bg-dark-primary border-t border-Gray-200 dark:border-white/10 ${APP_LAYOUT_CLASSES.footerHeight} relative z-[100] ${
        isRecorder ? 'hidden' : ''
      }`}
    >
      <div className="footer-inner flex items-center justify-between w-full gap-1 md:gap-2">
        {/* Left: primary audio & video controls */}
        <div className="footer-left flex items-center gap-0.5 sm:gap-1 md:gap-2 relative z-50 shrink-0">
          <MicrophoneIcon />
          <WebcamIcon />
        </div>

        {/* Center: Tencent Meeting style primary meeting actions */}
        <div className="footer-middle flex items-center justify-end sm:justify-center gap-0.5 sm:gap-1 md:gap-1.5 3xl:gap-2.5 flex-1 min-w-0">
          <ScreenshareIcon />
          <InviteIcon />
          <ParticipantIcon />
          {allowChat && <ChatIcon />}
          <RecordingIcon />
          <ReactionsIcon />
          <MenusIcon isAdmin={isAdmin} />
          <div className="icon block md:hidden ms-0.5">
            <EndMeetingButton />
          </div>
        </div>

        {/* Right: prominent red End / Leave button on desktop */}
        <div className="footer-right hidden md:flex items-center justify-end shrink-0">
          <EndMeetingButton />
        </div>

        {/* Hidden mounts preserve remote state sync effects for tools grouped under More */}
        <div className="hidden" aria-hidden="true">
          <WhiteboardIcon />
          <SharedNotePadIcon />
          <PollsIcon />
          <BreakoutRoomsIcon />
        </div>
      </div>
    </footer>
  );
};

export default React.memo(Footer);
