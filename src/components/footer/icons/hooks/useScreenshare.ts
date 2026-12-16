import { useCallback, useEffect, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { createLocalScreenTracks, ScreenShareCaptureOptions, Track } from 'livekit-client';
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

const useScreenshare = (): UseScreenshareReturn => {
  const dispatch = useAppDispatch();
  const currentRoom = getMediaServerConnRoom();
  const { t } = useTranslation();

  const { allowScreenShare, isMobileOrTablet, showTooltip } = useMemo(() => {
    const session = store.getState().session;
    const deviceType = session.userDeviceType;
    return {
      allowScreenShare: !!session.currentRoom.metadata?.roomFeatures?.allowScreenShare,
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

  const endScreenShare = useCallback(async () => {
    if (hybrid) {
      if (isActiveScreenshare) {
        unpublishNativeMedia(NativeMediaSource.SCREENSHARE);
      }
      return;
    }
    if (isActiveScreenshare && currentRoom) {
      for (const publication of currentRoom.localParticipant.trackPublications.values()) {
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
  }, [hybrid, isActiveScreenshare, dispatch, currentRoom]);

  // Stop active screen sharing immediately when locked or when presenter permission is revoked.
  // NOTE: native lock/revocation is also handled in useHybridLockForwarder (nativeBridge/hooks.ts)
  useEffect(() => {
    if ((isLocked || !hasSharePermission) && isActiveScreenshare) {
      void endScreenShare();
    }
    //eslint-disable-next-line
  }, [isLocked, hasSharePermission, isActiveScreenshare]);

  // for special case when user cancels sharing from browser directly
  useEffect(() => {
    if (hybrid) return;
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
          audio: true,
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
            await currentRoom.localParticipant.publishTrack(track, {
              simulcast: false,
              degradationPreference: 'maintain-resolution',
              screenShareEncoding: preset.encoding,
              videoEncoding: preset.encoding,
            });
          } else {
            await currentRoom.localParticipant.publishTrack(track);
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
      console.error('screenshare error', e);
      const name = e?.name ?? '';
      if (name !== 'NotAllowedError' && name !== 'PermissionDeniedError' && name !== 'AbortError') {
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
