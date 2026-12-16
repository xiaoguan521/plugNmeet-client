import React, { useEffect, useMemo, useRef } from 'react';
import { RemoteAudioTrack } from 'livekit-client';
import { throttle } from 'es-toolkit';

import {
  registerManagedAudio,
  tryPlayAudioElement,
} from '../../../helpers/livekit/audioPlaybackManager';
import { useAppSelector } from '../../../store';
import { participantsSelector } from '../../../store/slices/participantSlice';

interface IAudioElmProps {
  audioTrack: RemoteAudioTrack;
  userId: string;
  isLocalUser: boolean;
}

const AudioElm = ({ audioTrack, userId, isLocalUser }: IAudioElmProps) => {
  const ref = useRef<HTMLAudioElement>(null);
  const isNatsServerConnected = useAppSelector((state) => state.roomSettings.isNatsServerConnected);
  const audioVolume = useAppSelector(
    (state) => participantsSelector.selectById(state, userId)?.audioVolume,
  );

  const throttledSetVolume = useMemo(
    () =>
      throttle((volume: number) => {
        if (audioTrack) {
          audioTrack.setVolume(volume);
        }
      }, 200), // Throttle to run at most every 200ms
    [audioTrack],
  );

  useEffect(() => {
    const el = ref.current;
    if (!el) {
      return;
    }
    const unregister = isLocalUser ? undefined : registerManagedAudio(el);
    audioTrack.attach(el);
    if (isLocalUser) {
      el.muted = true;
      audioTrack.setVolume(0);
    } else {
      if (typeof audioVolume !== 'undefined') {
        audioTrack.setVolume(audioVolume);
      }
      void tryPlayAudioElement(el);
    }

    return () => {
      unregister?.();
      audioTrack.detach(el);
    };
    //eslint-disable-next-line
  }, [audioTrack, isLocalUser]);

  useEffect(() => {
    if (isLocalUser) {
      audioTrack.setVolume(0);
    } else if (typeof audioVolume !== 'undefined') {
      throttledSetVolume(audioVolume);
    }
  }, [audioVolume, throttledSetVolume, isLocalUser, audioTrack]);

  useEffect(() => {
    const el = ref.current;
    if (!el) {
      return;
    }
    if (!isNatsServerConnected && !isLocalUser) {
      el.pause();
    } else if ((isNatsServerConnected || isLocalUser) && el.paused) {
      void tryPlayAudioElement(el);
    }
  }, [isNatsServerConnected, isLocalUser]);

  return (
    <div style={{ display: 'none' }}>
      <audio autoPlay muted={isLocalUser} ref={ref} />
    </div>
  );
};

export default React.memo(AudioElm);
