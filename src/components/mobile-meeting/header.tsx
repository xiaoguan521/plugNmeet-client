import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  getConfigValue,
  getConnectionQualityColor,
  isDefaultEnglishRoomTitle,
} from '../../helpers/utils';
import useLogo from '../../helpers/hooks/useLogo';
import { useAppSelector } from '../../store';
import { selectVisibleParticipants } from '../../store/slices/participantSlice';
import BackToMainBtn from '../breakout-room/backToMainBtn';
import { ConnectionStatusPanel } from '../header/connectionStatus';
import DurationView from '../header/durationView';
import EndMeetingButton from '../footer/icons/endMeeting';
import InviteParticipantModal from '../participants/inviteParticipantModal';
import { sendNativeControl, useSupportsNativeMinimize } from '../../helpers/nativeBridge/controls';
import { useMeeting } from './context';
import { Icon } from './icons';
import { duration } from './model';
import { Sheet } from './sheet';

function Clock() {
  const started = Number(useAppSelector((s) => s.session.currentRoom.metadata?.startedAt));
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);
  if (!started) return null;
  return <span>{duration((now - (started < 1e12 ? started * 1000 : started)) / 1000, true)}</span>;
}

export function useVisiblePeople() {
  return useAppSelector((s) =>
    selectVisibleParticipants(
      s,
      !!s.session.currentUser?.metadata?.isAdmin,
      '',
      !!s.session.currentRoom.metadata?.roomFeatures?.allowViewOtherUsersList,
      s.session.currentUser?.userId,
    ),
  );
}

export function MobileHeader() {
  const { t } = useTranslation();
  const { online, panel, show, back, recording } = useMeeting();
  const room = useAppSelector((s) => s.session.currentRoom);
  const cloud = useAppSelector((s) => s.session.isActiveRecording);
  const quality = useAppSelector((s) => s.session.overallConnectionQuality);
  const people = useVisiblePeople();
  const hosts = people.filter((p) => p.isAdmin && !p.waitForApproval).map((p) => p.name);
  const configured = getConfigValue('customLogo', '', 'CUSTOM_LOGO');
  const canMinimize = useSupportsNativeMinimize();
  const brand = getConfigValue<string>('companyName', '');
  const logo = useLogo();
  const name = room.metadata?.roomTitle;
  const title =
    !name || isDefaultEnglishRoomTitle(name)
      ? t('header.default-room-title', { defaultValue: '视频会议' })
      : name;
  useEffect(() => {
    document.title = title;
  }, [title]);

  return (
    <>
      <header className="mm-header">
        <button
          type="button"
          className="mm-details"
          onClick={() => show('details')}
          aria-label={'会议详情，' + title}
        >
          <img className="mm-logo" src={logo} alt={brand || (configured ? '' : '神玥软件')} />
          <span className="mm-info">
            <span className="mm-name">
              <strong>{title}</strong>
              <Icon name="down" />
              {(cloud || recording) && <span className="mm-recording">录制中</span>}
            </span>
            <span className="mm-meta">
              {brand && <span>{brand}</span>}
              {online ? (
                <>
                  <span
                    style={{ color: quality ? getConnectionQualityColor(quality) : undefined }}
                    aria-label={
                      quality ? t('header.connection-status.qualities.' + quality) : '网络已连接'
                    }
                  >
                    <Icon name="signal" />
                  </span>
                  <Clock />
                </>
              ) : (
                '正在连接…'
              )}
            </span>
          </span>
        </button>
        <div className="mm-header-actions">
          <BackToMainBtn />
          {canMinimize && (
            <button
              type="button"
              className="mm-minimize"
              onClick={() => sendNativeControl('MINIMIZE_MEETING')}
              aria-label="最小化会议"
              title="最小化"
            >
              <span>
                <Icon name="minimize" />
              </span>
            </button>
          )}
          <EndMeetingButton mobile />
        </div>
      </header>
      <div hidden>
        <DurationView />
      </div>
      {panel === 'details' && (
        <Sheet title="会议详情" close={back}>
          <h3>{title}</h3>
          <p className="mm-note">
            会议号　
            {/^\d{9}$/.test(room.roomId)
              ? room.roomId.replace(/(\d{3})(\d{3})(\d{3})/, '$1 $2 $3')
              : room.roomId}
          </p>
          <p className="mm-note">主持人　{hosts.join('、') || '暂无'}</p>
          <button type="button" className="mm-action mm-primary" onClick={() => show('invite')}>
            <Icon name="invite" />
            邀请成员
          </button>
          <h3>网络详情</h3>
          {online ? <ConnectionStatusPanel /> : '正在连接…'}
        </Sheet>
      )}
      {panel === 'invite' && <InviteParticipantModal onClose={back} />}
    </>
  );
}
