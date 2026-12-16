import { toast } from 'react-toastify';
import { useAppDispatch, useAppSelector } from '../../store';
import { setActiveSidePanel } from '../../store/slices/bottomIconsActivitySlice';
import { useHybridLockForwarder } from '../../helpers/nativeBridge';
import MediaDegradationBanner from '../header/mediaDegradationBanner';
import MainAreaWithPip from '../main-area';
import BreakoutRoomsIcon from '../footer/icons/breakoutRooms';
import MicrophoneIcon from '../footer/icons/microphone';
import WebcamIcon from '../footer/icons/webcam';
import PollsIcon from '../footer/icons/polls';
import SharedNotePadIcon from '../footer/icons/sharedNotePad';
import WhiteboardIcon from '../footer/icons/whiteboard';
import { MobileContext, useMeeting, useMeetingUI } from './context';
import { MobileHeader } from './header';
import { useDevices } from './devices';
import { Icon } from './icons';
import { More } from './more';
import './mobile.css';

function Toolbar() {
  const { show, devices } = useMeeting();
  const dispatch = useAppDispatch();
  const chat = useAppSelector(
    (s) => s.session.currentRoom.metadata?.roomFeatures?.chatFeatures?.isAllow,
  );
  const unread = useAppSelector(
    (s) => s.bottomIconsActivity.totalUnreadChatMsgs || s.roomSettings.unreadMsgFrom.length,
  );
  return (
    <footer className="mm-toolbar" aria-label="会议操作">
      <MicrophoneIcon mobile />
      <WebcamIcon mobile />
      <button
        className="mm-tool"
        onClick={() => {
          void devices.refresh();
          show('audio');
        }}
      >
        <Icon name="headset" />
        音频设备
      </button>
      <button
        className="mm-tool"
        aria-label={chat && unread ? '聊天，有未读消息' : '聊天'}
        onClick={() =>
          chat ? dispatch(setActiveSidePanel('CHAT')) : toast.info('本场会议未开放聊天')
        }
      >
        <Icon name="chat" />
        {!!chat && !!unread && <span className="mm-unread" />}聊天
      </button>
      <button className="mm-tool" onClick={() => show('more')}>
        <Icon name="more" />
        更多
      </button>
    </footer>
  );
}

export default function MobileMeeting() {
  useHybridLockForwarder();
  const devices = useDevices();
  const value = useMeetingUI(devices);
  return (
    <MobileContext.Provider value={value}>
      <div className="mm-meeting">
        <MobileHeader />
        <MediaDegradationBanner />
        <MainAreaWithPip />
        <Toolbar />
        <More />
        <div hidden aria-hidden="true">
          <WhiteboardIcon />
          <SharedNotePadIcon />
          <PollsIcon />
          <BreakoutRoomsIcon />
        </div>
      </div>
    </MobileContext.Provider>
  );
}
