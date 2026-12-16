import { useCallback, useEffect, useMemo, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ConnectionState,
  createLocalScreenTracks,
  type LocalTrackPublication,
  RoomEvent,
  ScreenShareCaptureOptions,
  Track,
} from 'livekit-client';
import { NativeMediaSource } from 'plugnmeet-protocol-js';

import { store, useAppDispatch, useAppSelector } from '../../../../store';
import { participantsSelector } from '../../../../store/slices/participantSlice';
import { updateIsActiveScreenshare } from '../../../../store/slices/bottomIconsActivitySlice';
import { updateScreenSharing } from '../../../../store/slices/sessionSlice';
import { getScreenSharePreset } from '../../../../helpers/utils';
import { getMediaServerConnRoom } from '../../../../helpers/livekit/utils';
import { addUserNotification } from '../../../../store/slices/roomSettingsSlice';
import {
  isHybridMode,
  publishNativeMedia,
  unpublishNativeMedia,
  useNativePublisherStatus,
} from '../../../../helpers/nativeBridge';

export interface UseScreenshareReturn {
  isScreenShareAllowed: boolean;
  isMobileOrTablet: boolean;
  showTooltip: boolean;
  hybrid: boolean;
  nativeAvailable: boolean;
  isActiveShare: boolean;
  isLocked: boolean;
  toggleScreenShare: () => Promise<void>;
  endScreenShare: () => Promise<void>;
}

let isPublishing = false;

const useScreenshare = (mobileAudio?: boolean): UseScreenshareReturn => {
  const mobile = mobileAudio !== undefined;
  const canPublish = useRef(false);
  const dispatch = useAppDispatch();
  const currentRoom = getMediaServerConnRoom();
  const { t } = useTranslation();

  const { isMobileOrTablet, showTooltip } = useMemo(() => {
    const session = store.getState().session;
    const deviceType = session.userDeviceType;
    return {
      isMobileOrTablet: deviceType === 'mobile' || deviceType === 'tablet',
      showTooltip: deviceType === 'desktop',
    };
  }, []);

  const currentUserId = useAppSelector((state) => state.session.currentUser?.userId);
  const isAdmin = useAppSelector((state) => !!state.session.currentUser?.metadata?.isAdmin);
  const isPresenter = useAppSelector((state) => {
    const participantPresenter = currentUserId
      ? participantsSelector.selectById(state, currentUserId)?.metadata?.isPresenter
      : undefined;
    return !!(participantPresenter ?? state.session.currentUser?.metadata?.isPresenter);
  });

  const allowScreenShare = useAppSelector(
    (s) => !!s.session.currentRoom.metadata?.roomFeatures?.allowScreenShare,
  );
  const hasSharePermission = isAdmin || isPresenter;
  const isScreenShareAllowed = allowScreenShare && hasSharePermission;

  const isActiveScreenshare = useAppSelector(
    (state) => state.bottomIconsActivity.isActiveScreenshare,
  );
  const sessionScreenSharing = useAppSelector((state) => state.session.screenSharing);
  const isScreenshareLock = useAppSelector(
    (state) => state.session.currentUser?.metadata?.lockSettings?.lockScreenSharing,
  );

  const hybrid = isHybridMode();
  const { available: nativeAvailable } = useNativePublisherStatus();

  const isLocked = useMemo(
    () => !!(isScreenshareLock && !hasSharePermission),
    [hasSharePermission, isScreenshareLock],
  );

  useEffect(() => {
    canPublish.current = isScreenShareAllowed && !isLocked;
    return () => {
      canPublish.current = false;
    };
  }, [isScreenShareAllowed, isLocked]);

  const endScreenShare = useCallback(async () => {
    if (hybrid) {
      if (isActiveScreenshare) {
        unpublishNativeMedia(NativeMediaSource.SCREENSHARE);
      }
      return;
    }
    if (currentRoom && (isActiveScreenshare || mobile)) {
      const publications = [...currentRoom.localParticipant.trackPublications.values()];
      // Stop the optional app-audio source before video. Never touch the mic.
      if (mobile)
        publications.sort(
          (a, b) =>
            Number(b.source === Track.Source.ScreenShareAudio) -
            Number(a.source === Track.Source.ScreenShareAudio),
        );
      for (const publication of publications) {
        if (
          (publication.source === Track.Source.ScreenShare ||
            publication.source === Track.Source.ScreenShareAudio) &&
          publication.track
        ) {
          await currentRoom.localParticipant.unpublishTrack(publication.track, true);
        }
      }
      dispatch(updateIsActiveScreenshare(false));
      dispatch(
        updateScreenSharing({
          isActive: false,
          sharedBy: '',
        }),
      );
    }
  }, [hybrid, isActiveScreenshare, dispatch, currentRoom, mobile]);

  // The browser may end screen capture without ending its optional audio
  // track. LiveKit unpublishes only the source for which it received 'ended'.
  useEffect(() => {
    if (!mobile || hybrid || !currentRoom) return;
    const participant = currentRoom.localParticipant;
    const stopped = (pub: LocalTrackPublication) => {
      if (
        pub.source !== Track.Source.ScreenShare ||
        participant.getTrackPublication(Track.Source.ScreenShare)
      )
        return;
      dispatch(updateIsActiveScreenshare(false));
      const sound = participant.getTrackPublication(Track.Source.ScreenShareAudio)?.track;
      if (sound) {
        sound.stop();
        void participant.unpublishTrack(sound, true).catch(() => {
          dispatch(
            addUserNotification({
              message: '共享声音已停止，请检查网络连接',
              typeOption: 'warning',
            }),
          );
        });
      }
    };
    currentRoom.on(RoomEvent.LocalTrackUnpublished, stopped);
    return () => {
      currentRoom.off(RoomEvent.LocalTrackUnpublished, stopped);
    };
  }, [currentRoom, mobile, hybrid, dispatch]);

  // Stop active screen sharing immediately when locked or when presenter permission is revoked.
  // NOTE: native lock/revocation is also handled in useHybridLockForwarder (nativeBridge/hooks.ts)
  useEffect(() => {
    if (
      (isLocked || !hasSharePermission || (mobile && !isScreenShareAllowed)) &&
      isActiveScreenshare
    ) {
      void endScreenShare().catch(() => {
        dispatch(
          addUserNotification({ message: '仍在共享，请通过系统投屏通知停止', typeOption: 'error' }),
        );
      });
    }
    //eslint-disable-next-line
  }, [
    isLocked,
    hasSharePermission,
    isActiveScreenshare,
    mobile,
    isScreenShareAllowed,
    dispatch,
    endScreenShare,
  ]);

  // for special case when user cancels sharing from browser directly
  useEffect(() => {
    if (hybrid) return;
    if (mobile && currentRoom?.localParticipant.getTrackPublication(Track.Source.ScreenShare))
      return;
    if (!sessionScreenSharing.isActive && isActiveScreenshare) {
      dispatch(updateIsActiveScreenshare(false));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionScreenSharing]);

  const toggleScreenShare = useCallback(async () => {
    if (isLocked || !hasSharePermission || isPublishing) {
      return;
    }

    // Enforce single active screen share across both Web and Hybrid (iOS/Android/Electron)
    if (!isActiveScreenshare && sessionScreenSharing.isActive) {
      dispatch(
        addUserNotification({
          message: t('footer.notice.already-active-screen-sharing'),
          typeOption: 'error',
        }),
      );
      return;
    }

    if (hybrid) {
      if (!nativeAvailable) return;
      if (!isActiveScreenshare) {
        publishNativeMedia(NativeMediaSource.SCREENSHARE);
      } else {
        unpublishNativeMedia(NativeMediaSource.SCREENSHARE);
      }
      return;
    }

    isPublishing = true;

    try {
      if (!isActiveScreenshare) {
        if (!currentRoom) {
          return;
        }

        const preset = getScreenSharePreset();
        const option: ScreenShareCaptureOptions = {
          audio: mobileAudio ?? true,
          ...(mobile ? ({ selfBrowserSurface: 'exclude', systemAudio: 'exclude' } as const) : {}),
          contentHint: 'detail',
        };
        const isSafari = /^((?!chrome|android).)*safari/i.test(navigator.userAgent);
        if (!isSafari) {
          option.resolution = { ...preset.resolution };
        }

        let localTracks;
        try {
          localTracks = await createLocalScreenTracks(option);
        } catch (captureErr: any) {
          const errName = captureErr?.name ?? '';
          const isUserCancel =
            errName === 'NotAllowedError' ||
            errName === 'PermissionDeniedError' ||
            errName === 'AbortError';
          if (isUserCancel || !option.audio) {
            throw captureErr;
          }
          // Fallback to video-only screen share (e.g. Electron on macOS/Linux or unsupported loopback audio).
          localTracks = await createLocalScreenTracks({
            ...option,
            audio: false,
          });
        }
        if (mobile) {
          const sharing = store.getState().session.screenSharing;
          const video = localTracks.find((track) => track.kind === Track.Kind.Video);
          if (
            !video ||
            !canPublish.current ||
            sharing.isActive ||
            currentRoom.state !== ConnectionState.Connected
          ) {
            localTracks.forEach((track) => track.stop());
            return;
          }
          localTracks.sort(
            (a, b) => Number(b.kind === Track.Kind.Video) - Number(a.kind === Track.Kind.Video),
          );
        }
        for (let i = 0; i < localTracks.length; i++) {
          const track = localTracks[i];
          if (track.kind === Track.Kind.Video) {
            try {
              if ('contentHint' in track.mediaStreamTrack) {
                track.mediaStreamTrack.contentHint = 'detail';
              }
            } catch {
              // ignore unsupported contentHint assignment
            }
            try {
              await currentRoom.localParticipant.publishTrack(track, {
                simulcast: false,
                degradationPreference: 'maintain-resolution',
                screenShareEncoding: preset.encoding,
                videoEncoding: preset.encoding,
              });
            } catch (error) {
              if (mobile) localTracks.forEach((t) => t.stop());
              throw error;
            }
          } else if (!mobile) {
            await currentRoom.localParticipant.publishTrack(track);
          } else {
            // Avoid re-transmitting the meeting's own playback from a monitor mix.
            const surface = currentRoom.localParticipant
              .getTrackPublication(Track.Source.ScreenShare)
              ?.track?.mediaStreamTrack.getSettings().displaySurface;
            if (!mobileAudio || !canPublish.current || surface !== 'browser') {
              track.stop();
              continue;
            }
            try {
              await currentRoom.localParticipant.publishTrack(track);
            } catch {
              track.stop();
            }
          }
        }
        if (mobile) {
          const participant = currentRoom.localParticipant;
          const screen = participant.getTrackPublication(Track.Source.ScreenShare);
          const audio = participant.getTrackPublication(Track.Source.ScreenShareAudio);
          if (
            !canPublish.current ||
            !screen?.track ||
            screen.track.mediaStreamTrack.readyState === 'ended'
          ) {
            for (const pub of [audio, screen]) {
              if (pub?.track) await participant.unpublishTrack(pub.track, true);
            }
            return;
          }
          if (mobileAudio && !audio?.track) {
            dispatch(
              addUserNotification({ message: '屏幕已共享，系统声音未开启', typeOption: 'warning' }),
            );
          }
        }

        dispatch(updateIsActiveScreenshare(true));
        dispatch(
          updateScreenSharing({
            isActive: true,
            sharedBy: currentRoom.localParticipant.identity,
          }),
        );
      } else {
        await endScreenShare();
      }
    } catch (e: any) {
      const name = e?.name ?? '';
      if (name !== 'NotAllowedError' && name !== 'PermissionDeniedError' && name !== 'AbortError') {
        console.error('screenshare error', e);
        dispatch(
          addUserNotification({
            message: t('footer.notice.screenshare-error'),
            typeOption: 'error',
          }),
        );
      }
    } finally {
      isPublishing = false;
    }
  }, [
    mobile,
    mobileAudio,
    isLocked,
    hasSharePermission,
    hybrid,
    nativeAvailable,
    isActiveScreenshare,
    sessionScreenSharing,
    currentRoom,
    dispatch,
    t,
    endScreenShare,
  ]);

  return {
    isScreenShareAllowed,
    isMobileOrTablet,
    showTooltip,
    hybrid,
    nativeAvailable,
    isActiveShare: isActiveScreenshare,
    isLocked,
    toggleScreenShare,
    endScreenShare,
  };
};

export default useScreenshare;
