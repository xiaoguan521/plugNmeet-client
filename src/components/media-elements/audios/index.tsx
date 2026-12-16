import React, { ReactElement, useEffect, useMemo, useState } from 'react';
import { LocalParticipant, RemoteAudioTrack, RemoteParticipant } from 'livekit-client';

import AudioElm from './audio';
import { CurrentConnectionEvents } from '../../../helpers/livekit/types';
import { getMediaServerConn } from '../../../helpers/livekit/utils';
import { store } from '../../../store';

const AudioElements = () => {
  const [audioSubscribers, setAudioSubscribers] =
    useState<Map<string, RemoteParticipant | LocalParticipant>>();
  const currentConnection = getMediaServerConn();
  const localUserId = store.getState().session.currentUser?.userId;

  useEffect(() => {
    if (currentConnection.audioSubscribersMap.size) {
      setAudioSubscribers(currentConnection.audioSubscribersMap);
    }
    currentConnection.on(CurrentConnectionEvents.AudioSubscribers, setAudioSubscribers);
    return () => {
      currentConnection.off(CurrentConnectionEvents.AudioSubscribers, setAudioSubscribers);
    };
  }, [currentConnection]);

  return useMemo(() => {
    if (!audioSubscribers) {
      return null;
    }
    const elms: Array<ReactElement> = [];
    for (const [userId, participant] of audioSubscribers) {
      // Never render an <audio> element for the local user (including Hybrid native-twin tracks):
      // on iOS Safari/WKWebView HTMLAudioElement.volume is read-only, so setVolume(0) cannot mute it
      // and playing own RemoteAudioTrack causes an infinite echo loop.
      if (localUserId && userId === localUserId) {
        continue;
      }
      for (const track of participant.audioTrackPublications.values()) {
        if (track.audioTrack && track.audioTrack instanceof RemoteAudioTrack) {
          elms.push(
            <AudioElm
              userId={userId}
              audioTrack={track.audioTrack}
              isLocalUser={userId === localUserId}
              key={track.trackSid}
            />,
          );
        }
      }
    }

    return elms;
  }, [audioSubscribers, localUserId]);
};

export default AudioElements;
