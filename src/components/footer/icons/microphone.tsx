import React, { useCallback, useEffect, useMemo, useRef } from 'react';
import { createLocalTracks, LocalAudioTrack, LocalTrack, Track } from 'livekit-client';
import { useTranslation } from 'react-i18next';
import { isEmpty } from 'es-toolkit/compat';
import clsx from 'clsx';
import { NativeMediaSource } from 'plugnmeet-protocol-js';

import { store, useAppDispatch, useAppSelector } from '../../../store';
import {
  updateIsActiveMicrophone,
  updateIsMicMuted,
  updateShowMicrophoneModal,
} from '../../../store/slices/bottomIconsActivitySlice';
import MicMenu from './mic-menu';
import MicrophoneModal from '../modals/microphone';
import {
  addAudioDevices,
  addUserNotification,
  updateMicrophoneConfig,
  updateSelectedAudioDevice,
} from '../../../store/slices/roomSettingsSlice';
import { getAudioPreset, sleep } from '../../../helpers/utils';
import { getMediaServerConnRoom } from '../../../helpers/livekit/utils';
import {
  applyNoiseSuppressorState,
  disableNoiseSuppressor,
} from '../../../helpers/libs/NoiseSuppressorTrackProcessor';
import { Microphone } from '../../../assets/Icons/Microphone';
import { MicrophoneOff } from '../../../assets/Icons/MicrophoneOff';
import { PlusIcon } from '../../../assets/Icons/PlusIcon';
import { CloseIconSVG } from '../../../assets/Icons/CloseIconSVG';
import { useMicrophoneActivity } from './hooks/useMicrophoneActivity';
import {
  isHybridMode,
  publishNativeMedia,
  muteNativeMedia,
  unmuteNativeMedia,
  useNativePublisherStatus,
} from '../../../helpers/nativeBridge';

import { MediaButton } from '../../mobile-meeting/controls';

const MicrophoneIcon = ({ mobile = false }: { mobile?: boolean }) => {
  const dispatch = useAppDispatch();
  const { t } = useTranslation();
  const currentRoom = getMediaServerConnRoom();
  const isPublishing = useRef<boolean>(false);

  const { showTooltip, isAdmin, defaultLock } = useMemo(() => {
    const session = store.getState().session;
    return {
      showTooltip: session.userDeviceType === 'desktop',
      isAdmin: !!session.currentUser?.metadata?.isAdmin,
      defaultLock: !!session.currentRoom?.metadata?.defaultLockSettings?.lockMicrophone,
    };
  }, []);

  const showMicrophoneModal = useAppSelector(
    (state) => state.bottomIconsActivity.showMicrophoneModal,
  );
  const isActiveMicrophone = useAppSelector(
    (state) => state.bottomIconsActivity.isActiveMicrophone,
  );
  const isMicLock = useAppSelector(
    (state) => state.session.currentUser?.metadata?.lockSettings?.lockMicrophone,
  );
  const isMicMuted = useAppSelector((state) => state.bottomIconsActivity.isMicMuted);
  const selectedAudioDevice = useAppSelector((state) => state.roomSettings.selectedAudioDevice);
  const knownAudioDevices = useAppSelector((state) => state.roomSettings.audioDevices);

  const hybrid = isHybridMode();
  const { available: nativeAvailable } = useNativePublisherStatus();

  const { showMutedTooltip, onDismissTooltip, muteOnStartRef } = useMicrophoneActivity(
    currentRoom,
    isMicMuted,
  );

  // Lock if not an admin & user-specific lock is set, or fall back to room default.
  const isLocked = useMemo(
    () => !isAdmin && (isMicLock ?? defaultLock),
    [isAdmin, isMicLock, defaultLock],
  );

  // for change in mic lock setting
  // NOTE: native lock handled in useHybridLockForwarder (nativeBridge/hooks.ts)
  useEffect(() => {
    if (!currentRoom) return;

    const closeMicOnLock = async (micTrack: LocalTrack) => {
      await currentRoom.localParticipant.unpublishTrack(micTrack, true);
      dispatch(updateIsActiveMicrophone(false));
      dispatch(updateIsMicMuted(false));
    };

    if (isLocked) {
      const mic = currentRoom.localParticipant.getTrackPublication(Track.Source.Microphone);
      if (mic && mic.track) {
        closeMicOnLock(mic.track).then();
      }
    }
  }, [isLocked, currentRoom, dispatch]);

  const muteUnmuteMic = useCallback(async () => {
    if (!currentRoom) {
      return;
    }
    const publication = currentRoom.localParticipant.getTrackPublication(Track.Source.Microphone);

    if (publication && publication.track) {
      if (publication.isMuted) {
        await currentRoom.localParticipant.setMicrophoneEnabled(true);
      } else {
        await currentRoom.localParticipant.setMicrophoneEnabled(false);
      }
    }
  }, [currentRoom]);

  const getTooltipText = () => {
    if (hybrid && !nativeAvailable) {
      return t('footer.icons.native-publisher-unavailable');
    }
    if (!isActiveMicrophone && !isLocked) {
      return t('footer.icons.start-microphone-sharing');
    } else if (!isActiveMicrophone && isLocked) {
      return t('footer.icons.microphone-locked');
    }

    if (isActiveMicrophone && !isMicMuted) {
      return t('footer.menus.mute-microphone');
    } else if (isActiveMicrophone && isMicMuted) {
      return t('footer.menus.unmute-microphone');
    }
  };

  const reportNoiseSuppressionFailure = useCallback(() => {
    dispatch(updateMicrophoneConfig({ noiseSuppression: false }));
    dispatch(
      addUserNotification({
        message: t('footer.modal.noise-suppression-failed'),
        typeOption: 'error',
      }),
    );
  }, [dispatch, t]);

  /**
   * Applies the requested GTCRN state to the live mic track. Returns whether it
   * succeeded and persists the *truthful* resulting state, so the switch never
   * shows suppression as on/off when the processor isn't.
   */
  const setTrackNoiseSuppression = useCallback(
    async (track: LocalAudioTrack, desired: boolean): Promise<boolean> => {
      const room = getMediaServerConnRoom();
      const isCurrent = () =>
        room?.localParticipant.getTrackPublication(Track.Source.Microphone)?.track === track;

      const ok = await applyNoiseSuppressorState(track, desired, isCurrent, () => {
        // Asynchronous worklet failure: detach and flip the preference off.
        void disableNoiseSuppressor(track).finally(reportNoiseSuppressionFailure);
      });

      if (ok) {
        dispatch(updateMicrophoneConfig({ noiseSuppression: desired }));
        return true;
      }
      // Enable failures leave it off, disable failures leave it on.
      dispatch(updateMicrophoneConfig({ noiseSuppression: !desired }));
      dispatch(
        addUserNotification({
          message: t('footer.modal.noise-suppression-failed'),
          typeOption: 'warning',
        }),
      );
      return false;
    },
    [dispatch, reportNoiseSuppressionFailure, t],
  );

  const publishMicrophone = useCallback(
    async (deviceId?: string) => {
      if (!currentRoom) {
        return;
      }

      const activeTrack = currentRoom.localParticipant.getTrackPublication(Track.Source.Microphone)
        ?.track as LocalAudioTrack | undefined;

      // Already publishing: never recapture/republish the mic. A device swap is
      // routed through LiveKit so the processor lifecycle stays intact.
      if (activeTrack) {
        if (deviceId && deviceId !== selectedAudioDevice) {
          const changed = await currentRoom.switchActiveDevice('audioinput', deviceId);
          if (mobile && !changed) throw new Error('Microphone switch failed');
          dispatch(updateSelectedAudioDevice(deviceId));
        }
        return;
      }

      if (isPublishing.current) {
        return;
      }
      isPublishing.current = true;

      let audioTrack: LocalTrack | undefined;
      let published = false;
      let effectiveDeviceId = deviceId;
      try {
        let localTracks: LocalTrack[];
        try {
          localTracks = await createLocalTracks({
            audio: effectiveDeviceId ? { deviceId: effectiveDeviceId } : true,
            video: false,
          });
        } catch (captureErr: any) {
          const capName = captureErr?.name ?? '';
          // Cached deviceId from sessionStorage may point to an unplugged mic; fall back to default.
          if (
            effectiveDeviceId &&
            (capName === 'OverconstrainedError' ||
              capName === 'NotFoundError' ||
              capName === 'DevicesNotFoundError')
          ) {
            effectiveDeviceId = undefined;
            dispatch(updateSelectedAudioDevice(''));
            localTracks = await createLocalTracks({
              audio: true,
              video: false,
            });
          } else {
            throw captureErr;
          }
        }

        audioTrack = localTracks.find((track) => track.kind === Track.Kind.Audio);

        if (audioTrack) {
          if (mobile) {
            const { currentUser, currentRoom: room } = store.getState().session;
            const locked =
              currentUser?.metadata?.lockSettings?.lockMicrophone ??
              room.metadata?.defaultLockSettings?.lockMicrophone;
            if (
              !currentUser ||
              (locked && !currentUser.metadata?.isAdmin) ||
              currentRoom.state !== 'connected'
            ) {
              audioTrack.stop();
              return;
            }
          }
          await currentRoom.localParticipant.publishTrack(audioTrack, {
            audioPreset: getAudioPreset(),
            source: Track.Source.Microphone,
          });
          published = true;

          // Attach only after the SDK owns the published track, because
          // `setProcessor` runs on the SDK's own AudioContext, which doesn't
          // exist until then. Read the preference fresh (not from a stale
          // closure) so the very first publish honours the current config.
          const wantNoiseSuppression =
            store.getState().roomSettings.microphoneConfig.noiseSuppression;
          if (wantNoiseSuppression && audioTrack instanceof LocalAudioTrack) {
            await setTrackNoiseSuppression(audioTrack, true);
          }

          // Flip the mic "active" only once the initial attach has settled: the
          // modal's live toggle keys off isActiveMicrophone, so exposing it
          // earlier would let the user toggle suppression while this attach is
          // still in flight and race the candidate.
          dispatch(updateIsActiveMicrophone(true));

          if (muteOnStartRef.current) {
            await currentRoom.localParticipant.setMicrophoneEnabled(false);
            dispatch(updateIsMicMuted(true));
          }

          // Populate available audio input devices for the MicMenu switcher.
          const resolvedDeviceId =
            effectiveDeviceId || audioTrack.mediaStreamTrack?.getSettings?.().deviceId || '';
          if (resolvedDeviceId) {
            dispatch(updateSelectedAudioDevice(resolvedDeviceId));
          }
          if (navigator.mediaDevices?.enumerateDevices) {
            void navigator.mediaDevices
              .enumerateDevices()
              .then((devices) => {
                const audioInputs = devices
                  .filter((d) => d.kind === 'audioinput' && d.deviceId)
                  .map((d) => ({ id: d.deviceId, label: d.label }));
                if (audioInputs.length > 0) {
                  dispatch(addAudioDevices(audioInputs));
                  if (!resolvedDeviceId) {
                    dispatch(updateSelectedAudioDevice(audioInputs[0].id));
                  }
                }
              })
              .catch(() => {
                // ignore device enumeration errors
              });
          }
        }
      } catch (e: any) {
        console.error(e);
        // Drop the candidate we captured so a failed publish leaves no live mic.
        if (!published) {
          audioTrack?.stop();
        }
        const errName = e?.name ?? '';
        if (errName === 'NotAllowedError' || errName === 'PermissionDeniedError') {
          dispatch(
            addUserNotification({
              message: t('footer.notice.mic-permission-denied', {
                defaultValue: '麦克风权限被拒绝，请在浏览器地址栏允许访问麦克风后重试',
              }),
              typeOption: 'error',
            }),
          );
        } else if (errName === 'NotFoundError' || errName === 'DevicesNotFoundError') {
          dispatch(
            addUserNotification({
              message: t('footer.notice.mic-not-found', {
                defaultValue: '未检测到可用的麦克风设备，请检查麦克风连接',
              }),
              typeOption: 'error',
            }),
          );
        } else {
          dispatch(
            addUserNotification({
              message: t('footer.notice.mic-open-failed', {
                defaultValue: '开启麦克风失败，请检查麦克风设备或浏览器权限',
              }),
              typeOption: 'error',
            }),
          );
        }
      } finally {
        isPublishing.current = false;
      }
    },
    [
      dispatch,
      mobile,
      currentRoom,
      muteOnStartRef,
      selectedAudioDevice,
      setTrackNoiseSuppression,
      t,
    ],
  );

  const onCloseMicrophoneModal = useCallback(
    async (deviceId?: string) => {
      dispatch(updateShowMicrophoneModal(false));
      if (isEmpty(deviceId)) {
        return;
      }
      try {
        await publishMicrophone(deviceId);
      } catch (error) {
        if (!mobile) throw error;
        dispatch(
          addUserNotification({ message: '切换失败，请检查设备和麦克风权限', typeOption: 'error' }),
        );
      }
    },
    [dispatch, publishMicrophone, mobile],
  );

  const manageMic = useCallback(async () => {
    if (hybrid) {
      if (isLocked || !nativeAvailable) return;
      if (!isActiveMicrophone) {
        publishNativeMedia(NativeMediaSource.MIC);
      } else if (isMicMuted) {
        unmuteNativeMedia(NativeMediaSource.MIC);
      } else {
        muteNativeMedia(NativeMediaSource.MIC);
      }
      return;
    }

    if (!isActiveMicrophone && !isLocked) {
      await publishMicrophone(selectedAudioDevice || undefined);
      return;
    }

    if (isActiveMicrophone) {
      await muteUnmuteMic();
    }
  }, [
    isActiveMicrophone,
    isMicMuted,
    isLocked,
    selectedAudioDevice,
    publishMicrophone,
    muteUnmuteMic,
    hybrid,
    nativeAvailable,
  ]);

  /** Live toggle callback for the mic modal; the modal guards repeated clicks. */
  const onNoiseSuppressionChange = useCallback(
    async (desired: boolean): Promise<boolean> => {
      const room = getMediaServerConnRoom();
      const track = room?.localParticipant.getTrackPublication(Track.Source.Microphone)?.track as
        | LocalAudioTrack
        | undefined;
      if (!track) {
        // No live mic (inactive/landing): nothing to process, just persist it.
        dispatch(updateMicrophoneConfig({ noiseSuppression: desired }));
        return true;
      }
      return setTrackNoiseSuppression(track, desired);
    },
    [dispatch, setTrackNoiseSuppression],
  );

  // only for initial if device was selected in landing page
  const didInitialAutoPublish = useRef(false);
  useEffect(() => {
    if (mobile || didInitialAutoPublish.current) {
      return;
    }
    didInitialAutoPublish.current = true;
    if (selectedAudioDevice) {
      sleep(500).then(() => onCloseMicrophoneModal(selectedAudioDevice));
    }
    //eslint-disable-next-line
  }, []);

  const micLabel = useMemo(() => {
    if (!isActiveMicrophone) {
      return t('footer.labels.mic-start');
    }
    return isMicMuted ? t('footer.labels.mic-unmute') : t('footer.labels.mic-mute');
  }, [isActiveMicrophone, isMicMuted, t]);

  const wrapperClasses = clsx(
    'relative footer-icon flex items-center h-[42px] md:h-[48px] 3xl:h-[54px] rounded-lg transition-colors duration-150 hover:bg-Gray-100 dark:hover:bg-white/10',
    {
      'cursor-not-allowed opacity-70': isLocked,
    },
  );

  const micWrapClasses = clsx(
    'microphone-wrap relative h-full flex items-center justify-center rounded-lg text-Gray-900 dark:text-gray-200',
    {
      'text-Red-400! dark:text-Red-400!': isLocked || (isMicMuted && isActiveMicrophone),
    },
  );

  const iconDivClasses = clsx(
    'min-w-[36px] sm:min-w-[44px] md:min-w-[54px] 3xl:min-w-[62px] h-full px-1 sm:px-1.5 relative flex flex-col items-center justify-center cursor-pointer rounded-lg',
    {
      'focus-ring': true,
      'has-tooltip': showTooltip,
      'cursor-not-allowed opacity-50': (hybrid && !nativeAvailable && !isLocked) || isLocked,
    },
  );

  return (
    <>
      {mobile ? (
        <MediaButton
          off={!isActiveMicrophone || isMicMuted}
          locked={isLocked}
          toggle={manageMic}
          autoStart={!!selectedAudioDevice && !isActiveMicrophone}
          warning={showMutedTooltip}
          dismiss={onDismissTooltip}
        />
      ) : (
        <div className={wrapperClasses}>
          {showMutedTooltip && (
            <div className="micro-muted-tooltip tooltip-left absolute -start-3 rtl:microphone-rtl-left bottom-[56px] 3xl:bottom-[64px]">
              <div className="inner w-max bg-Gray-50 dark:bg-dark-secondary2 rounded-lg shadow-lg px-4 pe-6 py-4 flex items-center gap-2 relative">
                <MicrophoneOff classes={'h-4 3xl:h-5 w-auto text-Red-600'} />
                <p className="text-sm text-gray-900 dark:text-white">
                  {t('footer.icons.you-are-muted')}
                </p>
                <button
                  className="text-gray-950 dark:text-white absolute cursor-pointer top-1 end-1"
                  onClick={onDismissTooltip}
                >
                  <CloseIconSVG />
                </button>
              </div>
            </div>
          )}
          <div className={micWrapClasses}>
            <button
              type="button"
              className={iconDivClasses}
              onClick={manageMic}
              aria-label={getTooltipText()}
            >
              <span className="tooltip tooltip-left -start-3 rtl:microphone-rtl-left">
                {getTooltipText()}
              </span>
              <span className="relative flex items-center justify-center h-5 w-5">
                {!isActiveMicrophone ? (
                  <>
                    <Microphone classes={'h-[18px] 3xl:h-5 w-auto'} />
                    <span className="add absolute -top-1 -end-1.5 z-10 flex items-center justify-center [&>svg]:h-3.5 [&>svg]:w-3.5 3xl:[&>svg]:h-4 3xl:[&>svg]:w-4">
                      {isLocked ? <i className="pnm-lock primaryColor" /> : <PlusIcon />}
                    </span>
                  </>
                ) : null}
                {!isMicMuted && isActiveMicrophone && (
                  <Microphone classes={'h-[18px] 3xl:h-5 w-auto'} />
                )}
                {isMicMuted && isActiveMicrophone && (
                  <MicrophoneOff classes={'h-[18px] 3xl:h-5 w-auto'} />
                )}
              </span>
              <span className="footer-icon-label hidden md:block text-[11px] 3xl:text-xs leading-tight mt-1 whitespace-nowrap">
                {micLabel}
              </span>
            </button>
            {isActiveMicrophone && (
              <MicMenu
                currentRoom={currentRoom}
                isActiveMicrophone={isActiveMicrophone}
                isMicMuted={isMicMuted}
                hybrid={hybrid}
                isLocked={isLocked}
              />
            )}
          </div>
        </div>
      )}
      {showMicrophoneModal && (
        <MicrophoneModal
          show={showMicrophoneModal}
          initialDeviceId={selectedAudioDevice}
          initialDevices={knownAudioDevices}
          mode={mobile && !isActiveMicrophone ? 'select' : 'publish'}
          onCloseMicrophoneModal={
            mobile && !isActiveMicrophone
              ? (id) => {
                  dispatch(updateShowMicrophoneModal(false));
                  if (id) dispatch(updateSelectedAudioDevice(id));
                }
              : onCloseMicrophoneModal
          }
          onDevicesLoaded={(devices) => dispatch(addAudioDevices(devices))}
          onNoiseSuppressionChange={onNoiseSuppressionChange}
        />
      )}
    </>
  );
};

export default MicrophoneIcon;
