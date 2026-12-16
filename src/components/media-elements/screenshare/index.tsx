import React, { ReactElement, useEffect, useMemo, useState } from 'react';
import {
  LocalTrackPublication,
  RemoteAudioTrack,
  RemoteTrackPublication,
  Track,
  VideoQuality,
} from 'livekit-client';
import { useTranslation } from 'react-i18next';

import VideoElm from './videoElm';
import AudioElm from './audioElm';
import { CurrentConnectionEvents } from '../../../helpers/livekit/types';
import { getMediaServerConn } from '../../../helpers/livekit/utils';
import useScreenshare from '../../footer/icons/hooks/useScreenshare';
import { ShareScreenIconSVG } from '../../../assets/Icons/ShareScreenIconSVG';
import { store, useAppSelector } from '../../../store';

const ScreenShareElements = () => {
  const { t } = useTranslation();
  const { endScreenShare } = useScreenshare();
  const currentUserId = useAppSelector((state) => state.session.currentUser?.userId);
  const isActiveScreenSharingView = useAppSelector(
    (state) => state.roomSettings.activeScreenSharingView,
  );
  const incomingScreensharePaused = useAppSelector(
    (state) => state.roomSettings.mediaDegradation.incomingScreensharePaused,
  );
  const [screenShareTracks, setScreenShareTracks] =
    useState<Map<string, Array<LocalTrackPublication | RemoteTrackPublication>>>();
  const [showLocalPreview, setShowLocalPreview] = useState(false);
  const currentConnection = getMediaServerConn();

  useEffect(() => {
    if (currentConnection.screenShareTracksMap.size) {
      setScreenShareTracks(currentConnection.screenShareTracksMap);
    }
    currentConnection.on(CurrentConnectionEvents.ScreenShareTracks, setScreenShareTracks);
    return () => {
      currentConnection.off(CurrentConnectionEvents.ScreenShareTracks, setScreenShareTracks);
    };
  }, [currentConnection]);

  useEffect(() => {
    screenShareTracks?.forEach((tracks, userId) => {
      const isOwnUser = Boolean(currentUserId && userId === currentUserId);
      tracks.forEach((track) => {
        if (track instanceof RemoteTrackPublication) {
          // For Hybrid native-twin own screenshare, only subscribe to video when user explicitly opens local preview
          const shouldEnable =
            isOwnUser && track.source === Track.Source.ScreenShare
              ? showLocalPreview
              : isActiveScreenSharingView;
          track.setEnabled(shouldEnable);
          if (shouldEnable && track.source === Track.Source.ScreenShare) {
            track.setVideoQuality(VideoQuality.HIGH);
          }
        }
      });
    });
  }, [screenShareTracks, isActiveScreenSharingView, currentUserId, showLocalPreview]);

  // Reset optional local preview toggle when sharing ends.
  useEffect(() => {
    let hasLocal = false;
    screenShareTracks?.forEach((tracks, userId) => {
      const isOwnUser = Boolean(currentUserId && userId === currentUserId);
      for (const tr of tracks) {
        if (
          tr.source === Track.Source.ScreenShare &&
          (tr instanceof LocalTrackPublication || isOwnUser)
        ) {
          hasLocal = true;
          break;
        }
      }
    });
    if (!hasLocal && showLocalPreview) {
      setShowLocalPreview(false);
    }
  }, [screenShareTracks, showLocalPreview, currentUserId]);

  return useMemo(() => {
    if (screenShareTracks) {
      const elm = Array<ReactElement>();

      screenShareTracks.forEach((tracks, userId) => {
        const isOwnUser = Boolean(currentUserId && userId === currentUserId);
        tracks.forEach((track) => {
          if (track.source === Track.Source.ScreenShare) {
            const isOwnShare = track instanceof LocalTrackPublication || isOwnUser;

            if (isOwnShare && !showLocalPreview) {
              elm.push(
                <div
                  key={track.trackSid}
                  className="w-full h-full flex items-center justify-center p-4"
                >
                  <div className="w-full max-w-lg rounded-2xl border border-emerald-500/30 bg-[#1a1d24] px-6 py-8 flex flex-col items-center text-center shadow-xl">
                    <div className="w-14 h-14 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400 mb-4">
                      <ShareScreenIconSVG classes="w-7 h-7" />
                    </div>
                    <div className="flex items-center gap-2 mb-2">
                      <span className="inline-block w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse" />
                      <h3 className="text-base sm:text-lg font-semibold text-white">
                        {t('screen-share.local-sharing-title', {
                          defaultValue: '您正在共享屏幕',
                        })}
                      </h3>
                    </div>
                    <p className="text-xs sm:text-sm text-gray-400 leading-relaxed mb-6 max-w-sm">
                      {t('screen-share.local-sharing-desc', {
                        defaultValue:
                          '其他参会者正在观看您的共享画面。已默认隐藏本地回显，以降低设备占用并避免画面递归掉帧。',
                      })}
                    </p>
                    <div className="flex items-center justify-center gap-3 flex-wrap">
                      <button
                        type="button"
                        onClick={() => void endScreenShare()}
                        className="px-4 py-2 rounded-lg bg-red-600 hover:bg-red-500 text-white text-sm font-medium cursor-pointer transition-colors"
                      >
                        {t('footer.icons.stop-screen-sharing', {
                          defaultValue: '停止共享',
                        })}
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowLocalPreview(true)}
                        className="px-4 py-2 rounded-lg bg-white/10 hover:bg-white/15 text-gray-200 text-sm font-medium border border-white/10 cursor-pointer transition-colors"
                      >
                        {t('screen-share.show-local-preview', {
                          defaultValue: '查看共享预览',
                        })}
                      </button>
                    </div>
                  </div>
                </div>,
              );
            } else if (isOwnShare && showLocalPreview) {
              elm.push(
                <div key={track.trackSid} className="relative w-full h-full">
                  <VideoElm track={track} userId={userId} />
                  <div className="absolute top-3 left-1/2 -translate-x-1/2 z-30 flex items-center gap-2 px-3 py-1.5 rounded-full bg-black/75 border border-white/15 text-xs text-white backdrop-blur-xs">
                    <span className="inline-block w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                    <span>
                      {t('screen-share.local-sharing-title', { defaultValue: '您正在共享屏幕' })}
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowLocalPreview(false)}
                      className="px-2 py-0.5 rounded bg-white/15 hover:bg-white/25 text-white cursor-pointer"
                    >
                      {t('screen-share.hide-local-preview', { defaultValue: '隐藏预览' })}
                    </button>
                    <button
                      type="button"
                      onClick={() => void endScreenShare()}
                      className="px-2 py-0.5 rounded bg-red-600 hover:bg-red-500 text-white cursor-pointer"
                    >
                      {t('footer.icons.stop-screen-sharing', { defaultValue: '停止共享' })}
                    </button>
                  </div>
                </div>,
              );
            } else if (track instanceof RemoteTrackPublication && !isActiveScreenSharingView) {
              const participants = store.getState().participants.entities;
              const name = participants[userId]?.name ?? userId;
              elm.push(
                <div
                  key={track.trackSid}
                  className="w-full h-full flex items-center justify-center p-4"
                >
                  <div className="w-full max-w-xl aspect-video bg-gray-900 overflow-hidden rounded-md flex items-center justify-center">
                    <p className="text-sm 3xl:text-base text-white text-center px-4">
                      {t('notifications.screen-share-view-disabled', { name })}
                    </p>
                  </div>
                </div>,
              );
            } else if (track instanceof RemoteTrackPublication && incomingScreensharePaused) {
              elm.push(
                <div
                  key={track.trackSid}
                  className="w-full h-full flex items-center justify-center p-4"
                >
                  <div className="w-full max-w-xl aspect-video bg-gray-900 overflow-hidden rounded-md flex flex-col items-center justify-center gap-3">
                    <p className="text-sm 3xl:text-base text-white text-center px-4">
                      {t('notifications.presentation-paused-weak-connection')}
                    </p>
                    <button
                      type="button"
                      onClick={() => currentConnection.adaptiveMedia?.resumeIncomingScreenshare()}
                      className="px-3 py-1.5 rounded-lg text-xs font-medium bg-white text-gray-900 hover:bg-gray-100 cursor-pointer"
                    >
                      {t('header.connection-status.resume-presentation')}
                    </button>
                  </div>
                </div>,
              );
            } else {
              elm.push(<VideoElm key={track.trackSid} track={track} userId={userId} />);
            }
          } else if (
            track.source === Track.Source.ScreenShareAudio &&
            track.audioTrack &&
            track.audioTrack instanceof RemoteAudioTrack &&
            userId !== store.getState().session.currentUser?.userId
          ) {
            // Skip own screen-share audio (including Hybrid native-twin RemoteAudioTrack) to prevent echo loop
            elm.push(<AudioElm key={track.trackSid} audioTrack={track.audioTrack} />);
          }
        });
      });

      return elm;
    } else {
      return null;
    }
  }, [
    screenShareTracks,
    isActiveScreenSharingView,
    incomingScreensharePaused,
    showLocalPreview,
    currentUserId,
    endScreenShare,
    currentConnection,
    t,
  ]);
};

export default ScreenShareElements;
