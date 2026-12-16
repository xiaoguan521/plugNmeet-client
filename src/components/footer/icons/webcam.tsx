import React, { useCallback, useEffect, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import clsx from 'clsx';
import { LocalTrack, Track } from 'livekit-client';
import { NativeMediaSource } from 'plugnmeet-protocol-js';

import { store, useAppDispatch, useAppSelector } from '../../../store';
import {
  updateIsActiveWebcam,
  updateIsWebcamMuted,
  updateShowVideoShareModal,
} from '../../../store/slices/bottomIconsActivitySlice';
import WebcamMenu from './webcam-menu';
import ShareWebcamModal from '../modals/webcam';
import {
  addVideoDevices,
  addUserNotification,
  updateSelectedVideoDevice,
} from '../../../store/slices/roomSettingsSlice';
import { getInputMediaDevices, sleep } from '../../../helpers/utils';
import {
  getFirstRealVideoDeviceId,
  getStoredVideoDeviceId,
  sortVideoDevices,
} from '../modals/microphone/deviceUtils';
import { getMediaServerConnRoom } from '../../../helpers/livekit/utils';
import { Camera } from '../../../assets/Icons/Camera';
import { CameraOff } from '../../../assets/Icons/CameraOff';
import { PlusIcon } from '../../../assets/Icons/PlusIcon';
import useWebcamPublisher from './hooks/useWebcamPublisher';
import {
  isHybridMode,
  muteNativeMedia,
  publishNativeMedia,
  unmuteNativeMedia,
  useNativePublisherStatus,
} from '../../../helpers/nativeBridge';

import { MediaButton } from '../../mobile-meeting/controls';

const WebcamIcon = ({ mobile = false }: { mobile?: boolean }) => {
  const dispatch = useAppDispatch();
  const currentRoom = getMediaServerConnRoom();
  const { t } = useTranslation();

  const { showTooltip, isAdmin, defaultLock, isWebcamAllowed } = useMemo(() => {
    const session = store.getState().session;
    const roomFeatures = session.currentRoom.metadata?.roomFeatures;
    const isAdmin = !!session.currentUser?.metadata?.isAdmin;

    let show = true;
    if (!roomFeatures?.allowWebcams) {
      show = false;
    } else if (roomFeatures?.adminOnlyWebcams && !isAdmin) {
      show = false;
    }

    return {
      showTooltip: session.userDeviceType === 'desktop',
      isAdmin,
      defaultLock: !!session.currentRoom?.metadata?.defaultLockSettings?.lockWebcam,
      isWebcamAllowed: show,
    };
  }, []);
  const showVideoShareModal = useAppSelector(
    (state) => state.bottomIconsActivity.showVideoShareModal,
  );
  const isActiveWebcam = useAppSelector((state) => state.bottomIconsActivity.isActiveWebcam);
  const isWebcamMuted = useAppSelector((state) => state.bottomIconsActivity.isWebcamMuted);

  const outgoingCameraPaused = useAppSelector(
    (state) => state.roomSettings.mediaDegradation.outgoingCameraPaused,
  );

  const hybrid = isHybridMode();
  const { available: nativeAvailable } = useNativePublisherStatus();
  const isMuted = isWebcamMuted;

  const isWebcamLock = useAppSelector(
    (state) => state.session.currentUser?.metadata?.lockSettings?.lockWebcam,
  );
  const virtualBackground = useAppSelector((state) => state.roomSettings.virtualBackground);
  const selectedVideoDevice = useAppSelector((state) => state.roomSettings.selectedVideoDevice);
  const knownVideoDevices = useAppSelector((state) => state.roomSettings.videoDevices);

  // Lock if not an admin & user-specific lock is set, or fall back to room default.
  const isWebcamLocked = useMemo(
    () => !isAdmin && (isWebcamLock ?? defaultLock),
    [isAdmin, isWebcamLock, defaultLock],
  );

  const { publishNewTrack } = useWebcamPublisher();

  // for change in webcam lock setting
  // NOTE: native lock handled in useHybridLockForwarder (nativeBridge/hooks.ts)
  useEffect(() => {
    if (!currentRoom) return;

    const closeWebcamOnLock = async (cameraTrack: LocalTrack) => {
      await currentRoom.localParticipant.unpublishTrack(cameraTrack, true);
      dispatch(updateIsActiveWebcam(false));
      dispatch(updateIsWebcamMuted(false));
    };

    if (isWebcamLocked) {
      const hasCameraTrack = currentRoom.localParticipant.getTrackPublication(Track.Source.Camera);
      if (hasCameraTrack && hasCameraTrack.track) {
        closeWebcamOnLock(hasCameraTrack.track).then();
      }
    }
  }, [isWebcamLocked, currentRoom, dispatch]);

  // this is required during changing webcam device
  useEffect(() => {
    if (mobile || !selectedVideoDevice || !isActiveWebcam || !currentRoom) {
      return;
    }

    const changeDevice = async (deviceId: string) => {
      await currentRoom.switchActiveDevice('videoinput', deviceId);
    };

    if (virtualBackground.type === 'none') {
      changeDevice(selectedVideoDevice).then();
    } else {
      // virtual background stream will be handled by its own hook
    }
  }, [mobile, selectedVideoDevice, isActiveWebcam, currentRoom, virtualBackground.type]);

  const onSelectedDevice = useCallback(
    async (deviceId: string) => {
      dispatch(updateSelectedVideoDevice(deviceId));
      if (!mobile) dispatch(updateIsActiveWebcam(true));
      await publishNewTrack(deviceId, undefined, virtualBackground, mobile);
    },
    [dispatch, publishNewTrack, virtualBackground, mobile],
  );

  // only for initial if device was selected in landing page.
  useEffect(() => {
    if (mobile) return;
    let deviceId = selectedVideoDevice;
    if (selectedVideoDevice === '' && knownVideoDevices.length === 0) {
      // the slice doesn't restore this device from storage on init
      deviceId = getStoredVideoDeviceId() ?? '';
    }
    if (!deviceId) {
      return;
    }

    const restoreDevice = async () => {
      if (knownVideoDevices.length === 0) {
        try {
          const devices = await getInputMediaDevices('video');
          const sorted = sortVideoDevices(devices.video);
          dispatch(addVideoDevices(sorted));
          // remembered device is gone; fall back to the first real one
          if (!sorted.some((device) => device.id === deviceId)) {
            deviceId = getFirstRealVideoDeviceId(sorted);
          }
          if (deviceId !== selectedVideoDevice) {
            dispatch(updateSelectedVideoDevice(deviceId));
          }
        } catch {
          // enumeration failed; still publish with the remembered deviceId
        }
      }
      if (deviceId) {
        sleep(500).then(() => onSelectedDevice(deviceId));
      }
    };

    restoreDevice().catch((e) => console.error('Failed to hydrate webcam devices:', e));
    //eslint-disable-next-line
  }, []);

  const toggleWebcam = useCallback(async () => {
    if (hybrid) {
      if (isWebcamLocked || !nativeAvailable) return;
      if (!isActiveWebcam) {
        publishNativeMedia(NativeMediaSource.WEBCAM);
      } else if (isWebcamMuted) {
        unmuteNativeMedia(NativeMediaSource.WEBCAM);
      } else {
        muteNativeMedia(NativeMediaSource.WEBCAM);
      }
      return;
    }

    if (isWebcamLocked || !currentRoom) {
      return;
    }

    if (!isActiveWebcam) {
      if (mobile || selectedVideoDevice !== '') {
        await onSelectedDevice(selectedVideoDevice);
      } else {
        dispatch(updateShowVideoShareModal(true));
      }
      return;
    }

    if (isWebcamMuted) {
      await currentRoom.localParticipant.setCameraEnabled(true);
    } else {
      await currentRoom.localParticipant.setCameraEnabled(false);
    }
  }, [
    hybrid,
    mobile,
    isWebcamLocked,
    nativeAvailable,
    isActiveWebcam,
    isWebcamMuted,
    selectedVideoDevice,
    currentRoom,
    onSelectedDevice,
    dispatch,
  ]);

  const getTooltipText = () => {
    if (hybrid && !nativeAvailable) {
      return t('footer.icons.native-publisher-unavailable');
    }
    if (!isActiveWebcam && isWebcamLocked) {
      return t('footer.icons.webcam-locked');
    }
    if (!isActiveWebcam && !isWebcamLocked) {
      return t('footer.icons.start-webcam');
    }
    if (isActiveWebcam && isMuted && outgoingCameraPaused) {
      return t('footer.icons.paused-by-connection-tooltip');
    }
    if (isActiveWebcam && isMuted) {
      return t('footer.icons.start-webcam');
    }
    if (isActiveWebcam && !isMuted) {
      return t('footer.icons.turn-off-webcam');
    }
    return ''; // Fallback
  };

  const renderIcon = () => {
    if (!isActiveWebcam) {
      // Webcam is not active at all
      const showPlusIcon =
        isWebcamLocked || (hybrid && !isActiveWebcam) || (!hybrid && selectedVideoDevice === '');

      if (showPlusIcon) {
        return (
          <>
            <Camera classes={'h-[18px] 3xl:h-5 w-auto'} />
            <span className="add absolute -top-1 -end-1.5 z-10 flex items-center justify-center [&>svg]:h-3.5 [&>svg]:w-3.5 3xl:[&>svg]:h-4 3xl:[&>svg]:w-4">
              {isWebcamLocked ? <i className="pnm-lock primaryColor" /> : <PlusIcon />}
            </span>
          </>
        );
      } else {
        // Not active, but a device is selected (web only, means it's off but ready to be turned on)
        return <CameraOff classes={'h-[18px] 3xl:h-5 w-auto'} />;
      }
    } else {
      // Webcam is active
      if (isMuted) {
        return <CameraOff classes={'h-[18px] 3xl:h-5 w-auto'} />;
      } else {
        return <Camera classes={'h-[18px] 3xl:h-5 w-auto'} />;
      }
    }
  };

  if (!isWebcamAllowed && !mobile) {
    return null;
  }

  const isCamOff = !isActiveWebcam || isMuted;
  const camLabel = isCamOff ? t('footer.labels.cam-start') : t('footer.labels.cam-stop');

  const wrapperClasses = clsx(
    'relative footer-icon flex items-center h-[42px] md:h-[48px] 3xl:h-[54px] rounded-lg transition-colors duration-150 hover:bg-Gray-100 dark:hover:bg-white/10',
    {
      'cursor-not-allowed opacity-70': isWebcamLocked,
    },
  );

  const camWrapClasses = clsx(
    'cam-wrap relative h-full flex items-center justify-center rounded-lg text-Gray-900 dark:text-gray-200',
    {
      'text-Red-400! dark:text-Red-400!':
        isWebcamLocked || (isActiveWebcam && isMuted && !outgoingCameraPaused),
      'text-amber-400!': !isWebcamLocked && isActiveWebcam && isMuted && outgoingCameraPaused,
    },
  );

  const iconDivClasses = clsx(
    'min-w-[36px] sm:min-w-[44px] md:min-w-[54px] 3xl:min-w-[62px] h-full px-1 sm:px-1.5 relative flex flex-col items-center justify-center cursor-pointer rounded-lg',
    {
      'focus-ring': true,
      'has-tooltip': showTooltip,
      'cursor-not-allowed opacity-50':
        (hybrid && !nativeAvailable && !isWebcamLocked) || isWebcamLocked,
    },
  );

  return (
    <>
      {mobile ? (
        <MediaButton
          video
          off={isCamOff}
          locked={!!isWebcamLocked || !isWebcamAllowed}
          toggle={toggleWebcam}
          autoStart={!!selectedVideoDevice && !isActiveWebcam}
        />
      ) : (
        <div className={wrapperClasses}>
          <div className={camWrapClasses}>
            <button
              type="button"
              className={iconDivClasses}
              onClick={() => toggleWebcam()}
              aria-label={getTooltipText()}
            >
              <span className="tooltip">{getTooltipText()}</span>
              <span className="relative flex items-center justify-center h-5 w-5">
                {renderIcon()}
              </span>
              <span className="footer-icon-label hidden md:block text-[11px] 3xl:text-xs leading-tight mt-1 whitespace-nowrap">
                {camLabel}
              </span>
            </button>
            {isActiveWebcam && (
              <WebcamMenu
                currentRoom={currentRoom}
                isHybrid={hybrid}
                toggleWebcam={toggleWebcam}
                isLocked={isWebcamLocked}
              />
            )}
          </div>
        </div>
      )}

      {showVideoShareModal && isWebcamAllowed && (
        <ShareWebcamModal
          onSelectedDevice={
            mobile
              ? (id) => {
                  if (isWebcamLocked) return;
                  void onSelectedDevice(id).catch(() => {
                    dispatch(
                      addUserNotification({
                        message: '开启视频失败，请检查摄像头权限',
                        typeOption: 'error',
                      }),
                    );
                  });
                }
              : onSelectedDevice
          }
          selectedDeviceId={selectedVideoDevice}
          displayWebcamSelection={true}
          initialDevices={knownVideoDevices}
        />
      )}
    </>
  );
};

export default WebcamIcon;
