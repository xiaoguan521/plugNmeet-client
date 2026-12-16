import React, { memo, useContext } from 'react';
import clsx from 'clsx';

import Avatar from './avatar';
import ParticipantName from './name';
import RaiseHandIcon from './icons/raiseHand';
import MicIcon from './icons/mic';
import WebcamIcon from './icons/webcam';
import ScreenShareIcon from './icons/screenShare';
import MenuIcon from './icons/menu';
import VisibilityIcon from './icons/visibility';
import PresenterIcon from './icons/presenterIcon';
import WaitingApproval from './waitingApproval';
import ConnectionQualityIcon from './icons/connectionQuality';

import { ICurrentUser } from '../../../store/slices/interfaces/session';
import { IVisibleParticipantInfo } from '../../../store/slices/interfaces/participant';
import { store, useAppSelector } from '../../../store';
import { MobileContext } from '../../mobile-meeting/context';

function MobileStatus({ person, own }: { person: IVisibleParticipantInfo; own: boolean }) {
  const meeting = useContext(MobileContext)!;
  const speaking = useAppSelector((s) => s.activeSpeakers.entities[person.userId]?.isSpeaking);
  const member = useAppSelector((s) => s.participants.entities[person.userId]);
  const sharing = useAppSelector((s) => s.session.screenSharing.sharedBy === person.userId);
  const muted = own ? meeting.devices.muted : !member?.audioTracks || member.isMuted;
  return (
    <small>
      {[
        person.isAdmin && '主持人',
        !person.isAdmin && member?.metadata?.isPresenter && '主讲人',
        sharing && '共享中',
        muted ? '已静音' : speaking ? '发言中' : '已开麦',
        own && (meeting.devices.videoOn ? '视频开' : '视频关'),
      ]
        .filter(Boolean)
        .join(' · ')}
    </small>
  );
}

interface IParticipantComponentProps {
  participant: IVisibleParticipantInfo;
  currentUser: ICurrentUser | undefined;
  isRemoteParticipant: boolean;
  isHighlighted?: boolean;
  openRemoveParticipantAlert(name: string, userId: string, type: string): void;
}

const ParticipantComponent = ({
  participant,
  currentUser,
  isRemoteParticipant,
  isHighlighted,
  openRemoveParticipantAlert,
}: IParticipantComponentProps) => {
  const onOpenRemoveParticipantAlert = (user_id: string, type: string) => {
    if (user_id === participant.userId) {
      openRemoveParticipantAlert(participant.name, user_id, type);
    }
  };
  const mobile = useContext(MobileContext);
  const currentUserIsAdmin = !!store.getState().session.currentUser?.metadata?.isAdmin;

  return (
    <div
      className={clsx(
        'flex items-center justify-between relative w-full gap-2 rounded-lg px-1 -mx-1 transition-colors duration-200',
        isHighlighted && 'bg-Green-100 dark:bg-Green-900',
      )}
    >
      <div className="left flex items-center gap-1.5 3xl:gap-[10px]">
        <Avatar participant={participant} />
        {mobile ? (
          <div className="mm-participant">
            <ParticipantName name={participant.name} isCurrentUser={!isRemoteParticipant} />
            <MobileStatus person={participant} own={!isRemoteParticipant} />
          </div>
        ) : (
          <ParticipantName
            name={participant.name}
            isCurrentUser={currentUser?.userId === participant.userId}
          />
        )}
      </div>
      <div className="right flex-auto flex items-center justify-end ms-2">
        <div className="icon-group flex items-center justify-center gap-1">
          <ConnectionQualityIcon userId={participant.userId} />
          <RaiseHandIcon userId={participant.userId} />
          <VisibilityIcon userId={participant.userId} />
          <PresenterIcon userId={participant.userId} />
          {(!mobile || isRemoteParticipant) && <WebcamIcon userId={participant.userId} />}
          <ScreenShareIcon userId={participant.userId} />
          {(!mobile || isRemoteParticipant) && (
            <MicIcon userId={participant.userId} isRemoteParticipant={isRemoteParticipant} />
          )}
          {currentUser?.userId !== participant.userId && (
            <MenuIcon
              userId={participant.userId}
              name={participant.name}
              isAdmin={participant.isAdmin}
              currentUserIsAdmin={currentUserIsAdmin}
              openRemoveParticipantAlert={onOpenRemoveParticipantAlert}
            />
          )}
        </div>
      </div>
      {currentUser?.metadata?.isAdmin && (
        <WaitingApproval
          userId={participant.userId}
          name={participant.name}
          openRemoveParticipantAlert={onOpenRemoveParticipantAlert}
        />
      )}
    </div>
  );
};

export default memo(ParticipantComponent);
