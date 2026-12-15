import React from 'react';
import { useAppSelector } from '../../../../store';
import { participantsSelector } from '../../../../store/slices/participantSlice';
import { Microphone } from '../../../../assets/Icons/Microphone';
import { MicrophoneOff } from '../../../../assets/Icons/MicrophoneOff';

interface IMicStatusProps {
  userId: string;
}

const MicStatus = ({ userId }: IMicStatusProps) => {
  const audioTracks = useAppSelector(
    (state) => participantsSelector.selectById(state, userId)?.audioTracks,
  );
  const isMuted = useAppSelector(
    (state) => participantsSelector.selectById(state, userId)?.isMuted,
  );

  const muted = !audioTracks || audioTracks <= 0 || isMuted;

  return (
    <div className="mic-status cursor-pointer w-7 h-7 text-white rounded-full bg-Gray-950/60 shadow-shadowXS flex items-center justify-center absolute end-3 top-3 z-30">
      {muted ? (
        <MicrophoneOff classes={'h-4 w-auto text-red-400'} />
      ) : (
        <Microphone classes={'h-4 w-auto text-emerald-400'} />
      )}
    </div>
  );
};

export default MicStatus;
