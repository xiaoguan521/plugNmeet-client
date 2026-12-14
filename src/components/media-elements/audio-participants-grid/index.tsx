import React, { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import clsx from 'clsx';

import { store, useAppSelector } from '../../../store';
import { participantsSelector } from '../../../store/slices/participantSlice';
import { selectIsSpeakingByUserId } from '../../../store/slices/activeSpeakersSlice';
import { generateAvatarInitial } from '../../../helpers/utils';
import { IParticipant } from '../../../store/slices/interfaces/participant';
import { Microphone } from '../../../assets/Icons/Microphone';
import { MicrophoneOff } from '../../../assets/Icons/MicrophoneOff';

const AVATAR_BG_CLASSES = [
  'bg-[#006EFF]',
  'bg-[#3B82F6]',
  'bg-[#0D9488]',
  'bg-[#6366F1]',
  'bg-[#D97706]',
  'bg-[#E11D48]',
];

function getAvatarBgClass(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) | 0;
  }
  return AVATAR_BG_CLASSES[Math.abs(hash) % AVATAR_BG_CLASSES.length];
}

interface IAudioParticipantCardProps {
  participant: IParticipant;
  isLocal: boolean;
  isSingle: boolean;
}

const AudioParticipantCard = React.memo(
  ({ participant, isLocal, isSingle }: IAudioParticipantCardProps) => {
    const { t } = useTranslation();
    const isSpeaking = useAppSelector(selectIsSpeakingByUserId(participant.userId));

    const isAdmin = !!participant.metadata?.isAdmin;
    const isRaisedHand = !!participant.metadata?.raisedHand?.isRaised;
    const profilePic = participant.metadata?.profilePic;
    const hasAudio = participant.audioTracks > 0;
    const isMuted = !hasAudio || participant.isMuted;
    const initials = generateAvatarInitial(participant.name);
    const avatarBg = getAvatarBgClass(participant.userId || participant.name);

    return (
      <div
        className={clsx(
          'audio-participant-card relative w-full min-w-0 flex flex-col items-center justify-center rounded-xl overflow-hidden select-none transition-all duration-150 bg-white dark:bg-dark-secondary2 border',
          isSingle
            ? 'aspect-[4/3] sm:aspect-video md:min-h-[340px]'
            : 'aspect-[4/3] sm:aspect-video md:min-h-[175px]',
          isSpeaking
            ? 'border-[#28C76F] ring-2 ring-[#28C76F]/70 shadow-lg'
            : 'border-Gray-200 dark:border-white/10 shadow-sm',
        )}
      >
        {/* Raised hand badge */}
        {isRaisedHand && (
          <div className="absolute top-3 end-3 z-10 flex items-center justify-center w-7 h-7 rounded-full bg-amber-500/20 border border-amber-400/50 text-sm">
            ✋
          </div>
        )}

        {/* Center avatar */}
        <div
          className={clsx(
            'rounded-full flex items-center justify-center text-white font-semibold overflow-hidden shadow-md transition-transform duration-150',
            isSingle
              ? 'w-20 h-20 sm:w-24 sm:h-24 md:w-28 md:h-28 text-2xl sm:text-3xl md:text-4xl'
              : 'w-11 h-11 sm:w-14 sm:h-14 md:w-16 md:h-16 text-base sm:text-xl md:text-2xl',
            !profilePic && avatarBg,
            isSpeaking && 'scale-105 ring-4 ring-[#28C76F]/30',
          )}
        >
          {profilePic ? (
            <img src={profilePic} alt={participant.name} className="w-full h-full object-cover" />
          ) : (
            initials
          )}
        </div>

        {/* Bottom-left Tencent Meeting style name pill */}
        <div className="absolute bottom-1.5 start-1.5 sm:bottom-2.5 sm:start-2.5 max-w-[calc(100%-12px)] sm:max-w-[calc(100%-16px)] flex items-center gap-1 sm:gap-1.5 px-1.5 sm:px-2.5 py-0.5 sm:py-1 rounded-md bg-black/55 backdrop-blur-xs text-white text-[11px] sm:text-xs">
          <span className="shrink-0 flex items-center">
            {isMuted ? (
              <MicrophoneOff classes="h-3.5 w-auto text-[#F54A45]" />
            ) : (
              <Microphone
                classes={clsx('h-3.5 w-auto', isSpeaking ? 'text-[#28C76F]' : 'text-gray-200')}
              />
            )}
          </span>
          <span className="truncate font-medium">
            {participant.name}
            {isLocal ? ` ${t('left-panel.me')}` : ''}
          </span>
          {isAdmin && (
            <span className="shrink-0 px-1.5 py-0.5 rounded bg-[#006EFF]/80 text-[10px] leading-none text-white">
              {t('footer.labels.host')}
            </span>
          )}
        </div>
      </div>
    );
  },
);

const AudioParticipantsGrid = () => {
  const allParticipants = useAppSelector(participantsSelector.selectAll);

  const { currentUserId, currentIsAdmin, allowViewOtherUsers } = useMemo(() => {
    const session = store.getState().session;
    return {
      currentUserId: session.currentUser?.userId,
      currentIsAdmin: !!session.currentUser?.metadata?.isAdmin,
      allowViewOtherUsers: !!session.currentRoom.metadata?.roomFeatures?.allowViewOtherUsersList,
    };
  }, []);

  const visibleParticipants = useMemo(() => {
    let list = allParticipants.filter(
      (p) =>
        p.name !== '' &&
        p.userId !== 'RECORDER_BOT' &&
        p.userId !== 'RTMP_BOT' &&
        !p.metadata?.waitForApproval,
    );

    if (!currentIsAdmin && !allowViewOtherUsers) {
      list = list.filter((p) => p.metadata?.isAdmin || p.userId === currentUserId);
    }

    // Place local user first, then hosts, then remaining participants.
    return [...list].sort((a, b) => {
      if (a.userId === currentUserId) return -1;
      if (b.userId === currentUserId) return 1;
      const aAdmin = a.metadata?.isAdmin ? 1 : 0;
      const bAdmin = b.metadata?.isAdmin ? 1 : 0;
      if (aAdmin !== bAdmin) return bAdmin - aAdmin;
      return a.name.localeCompare(b.name);
    });
  }, [allParticipants, currentIsAdmin, allowViewOtherUsers, currentUserId]);

  if (visibleParticipants.length === 0) {
    return null;
  }

  const count = visibleParticipants.length;
  const gridClasses = clsx('grid gap-2 sm:gap-3 md:gap-4 w-full m-auto', {
    'grid-cols-1 max-w-[600px]': count === 1,
    'grid-cols-1 sm:grid-cols-2 max-w-[1040px]': count === 2,
    'grid-cols-2 max-w-[1040px]': count >= 3 && count <= 4,
    'grid-cols-2 md:grid-cols-3 max-w-[1280px]': count >= 5 && count <= 9,
    'grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 max-w-[1440px]': count > 9,
  });

  return (
    <div className="audio-participants-stage w-full h-full flex overflow-y-auto scrollBar p-2.5 sm:p-4 md:p-6">
      <div className={gridClasses}>
        {visibleParticipants.map((participant) => (
          <AudioParticipantCard
            key={participant.userId}
            participant={participant}
            isLocal={participant.userId === currentUserId}
            isSingle={count === 1}
          />
        ))}
      </div>
    </div>
  );
};

export default React.memo(AudioParticipantsGrid);
