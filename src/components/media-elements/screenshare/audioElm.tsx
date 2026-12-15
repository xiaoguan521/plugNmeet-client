import React, { useEffect, useMemo, useRef } from 'react';
import { RemoteAudioTrack } from 'livekit-client';
import { throttle } from 'es-toolkit';

import {
  registerManagedAudio,
  tryPlayAudioElement,
} from '../../../helpers/livekit/audioPlaybackManager';
import { useAppSelector } from '../../../store';

interface IAudioElmProps {
  audioTrack: RemoteAudioTrack;
}

const AudioElm = ({ audioTrack }: IAudioElmProps) => {
  const roomScreenShareAudioVolume = useAppSelector(
    (state) => state.roomSettings.roomScreenShareAudioVolume,
  );
  const isNatsServerConnected = useAppSelector((state) => state.roomSettings.isNatsServerConnected);
  const ref = useRef<HTMLAudioElement>(null);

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
    const unregister = registerManagedAudio(el);
    audioTrack.attach(el);
    audioTrack.setVolume(roomScreenShareAudioVolume);
    void tryPlayAudioElement(el);

    return () => {
      unregister();
      audioTrack.detach(el);
    };
    //eslint-disable-next-line
  }, [audioTrack]);

  useEffect(() => {
    throttledSetVolume(roomScreenShareAudioVolume);
  }, [roomScreenShareAudioVolume, throttledSetVolume]);

  useEffect(() => {
    const el = ref.current;
    if (!el) {
      return;
    }
    if (!isNatsServerConnected) {
      el.pause();
    } else if (isNatsServerConnected && el.paused) {
      void tryPlayAudioElement(el);
    }
  }, [isNatsServerConnected]);

  return (
    <div style={{ display: 'none' }}>
      <audio autoPlay ref={ref} />
    </div>
  );
};

export default AudioElm;
