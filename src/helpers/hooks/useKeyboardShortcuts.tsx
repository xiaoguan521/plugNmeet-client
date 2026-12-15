import { Room, Track } from 'livekit-client';
import { useHotkeys } from 'react-hotkeys-hook';
import { NativeMediaSource } from 'plugnmeet-protocol-js';

import { store, useAppDispatch } from '../../store';
import {
  setActiveSidePanel,
  updateIsActiveMicrophone,
  updateIsActiveWebcam,
  updateIsMicMuted,
  updateIsWebcamMuted,
  updateShowLockSettingsModal,
  updateShowMicrophoneModal,
  updateShowVideoShareModal,
} from '../../store/slices/bottomIconsActivitySlice';
import {
  updateSelectedAudioDevice,
  updateSelectedVideoDevice,
  updateShowRoomSettingsModal,
  updateVirtualBackground,
} from '../../store/slices/roomSettingsSlice';
import {
  getNativePublisherStatus,
  isHybridMode,
  muteNativeMedia,
  publishNativeMedia,
  unmuteNativeMedia,
  unpublishNativeMedia,
} from '../nativeBridge';

const useKeyboardShortcuts = (currentRoom?: Room) => {
  const dispatch = useAppDispatch();

  // muteUnmute start (ctrl+option+m)
  const muteUnmute = (currentRoom: Room) => {
    if (isHybridMode()) {
      const { isActiveMicrophone, isMicMuted } = store.getState().bottomIconsActivity;
      if (!isActiveMicrophone || !getNativePublisherStatus().available) {
        return;
      }
      if (isMicMuted) {
        unmuteNativeMedia(NativeMediaSource.MIC);
      } else {
        muteNativeMedia(NativeMediaSource.MIC);
      }
      return;
    }
    if (currentRoom) {
      currentRoom.localParticipant.audioTrackPublications.forEach(async (publication) => {
        if (publication.track && publication.track.source === Track.Source.Microphone) {
          if (publication.isMuted) {
            await publication.track.unmute();
            dispatch(updateIsMicMuted(false));
          } else {
            await publication.track.mute();
            dispatch(updateIsMicMuted(true));
          }
        }
      });
    }
  };

  useHotkeys(
    'ctrl+alt+m',
    () => {
      if (currentRoom) {
        muteUnmute(currentRoom);
      }
    },
    [currentRoom],
  );
  // muteUnmute end (ctrl+option+m)

  // start audio (ctrl+alt+a)
  useHotkeys('ctrl+alt+a', () => {
    const session = store.getState().session;
    const isAdmin = !!session.currentUser?.metadata?.isAdmin;
    const lockMicrophone = session.currentUser?.metadata?.lockSettings?.lockMicrophone;
    const defaultLockMicrophone =
      session.currentRoom?.metadata?.defaultLockSettings?.lockMicrophone;
    if (!isAdmin && (lockMicrophone ?? defaultLockMicrophone)) {
      return;
    }

    const bottomIconsActivity = store.getState().bottomIconsActivity;
    if (bottomIconsActivity.isActiveMicrophone) {
      return;
    }

    if (isHybridMode()) {
      if (!getNativePublisherStatus().available) return;
      publishNativeMedia(NativeMediaSource.MIC);
      return;
    }

    if (!bottomIconsActivity.showMicrophoneModal) {
      dispatch(updateShowMicrophoneModal(true));
    }
  });

  // leaveMic start (ctrl+alt+o)
  const leaveMic = (currentRoom: Room) => {
    if (isHybridMode()) {
      unpublishNativeMedia(NativeMediaSource.MIC);
      return;
    }
    currentRoom.localParticipant.audioTrackPublications.forEach(async (publication) => {
      if (publication.track && publication.kind === Track.Kind.Audio) {
        await currentRoom.localParticipant.unpublishTrack(publication.track, true);
      }
    });
    dispatch(updateIsActiveMicrophone(false));
    dispatch(updateIsMicMuted(false));
    dispatch(updateSelectedAudioDevice(''));
  };

  useHotkeys(
    'ctrl+alt+o',
    () => {
      if (currentRoom) {
        leaveMic(currentRoom);
      }
    },
    [currentRoom],
  );
  // leaveMic end (ctrl+alt+o)

  // start video (ctrl+alt+v)
  useHotkeys('ctrl+alt+v', () => {
    const session = store.getState().session;
    const isAdmin = !!session.currentUser?.metadata?.isAdmin;
    const lockWebcam = session.currentUser?.metadata?.lockSettings?.lockWebcam;
    const defaultLockWebcam = session.currentRoom?.metadata?.defaultLockSettings?.lockWebcam;
    if (!isAdmin && (lockWebcam ?? defaultLockWebcam)) {
      return;
    }

    const bottomIconsActivity = store.getState().bottomIconsActivity;
    if (bottomIconsActivity.isActiveWebcam) {
      return;
    }

    if (isHybridMode()) {
      if (!getNativePublisherStatus().available) return;
      publishNativeMedia(NativeMediaSource.WEBCAM);
      return;
    }

    if (!bottomIconsActivity.showVideoShareModal) {
      dispatch(updateShowVideoShareModal(true));
    }
  });

  // start close video (ctrl+alt+x)
  const leaveWebcam = (currentRoom: Room) => {
    if (isHybridMode()) {
      unpublishNativeMedia(NativeMediaSource.WEBCAM);
      return;
    }
    currentRoom.localParticipant.videoTrackPublications.forEach(async (publication) => {
      if (publication.track && publication.track.source === Track.Source.Camera) {
        await currentRoom.localParticipant.unpublishTrack(publication.track, true);
      }
    });
    dispatch(updateIsActiveWebcam(false));
    dispatch(updateIsWebcamMuted(false));
    dispatch(updateSelectedVideoDevice(''));
    dispatch(
      updateVirtualBackground({
        type: 'none',
      }),
    );
  };

  useHotkeys(
    'ctrl+alt+x',
    () => {
      if (currentRoom) {
        const isActiveWebcam = store.getState().bottomIconsActivity.isActiveWebcam;
        if (isActiveWebcam) {
          leaveWebcam(currentRoom);
        }
      }
    },
    [currentRoom],
  );
  // close video (ctrl+alt+x) end

  // toggle users' list (ctrl+alt+u)
  useHotkeys('ctrl+alt+u', () => {
    dispatch(setActiveSidePanel('PARTICIPANTS'));
  });

  // toggle chat (ctrl+alt+c)
  useHotkeys('ctrl+alt+c', () => {
    dispatch(setActiveSidePanel('CHAT'));
  });

  // toggle locks options (ctrl+alt+l)
  useHotkeys('ctrl+alt+l', () => {
    const isAdmin = store.getState().session.currentUser?.metadata?.isAdmin;
    if (!isAdmin) {
      return;
    }
    const showLockSettingsModal = store.getState().bottomIconsActivity.showLockSettingsModal;
    dispatch(updateShowLockSettingsModal(!showLockSettingsModal));
  });

  // toggle settings (ctrl+alt+s)
  useHotkeys('ctrl+alt+s', () => {
    const isShowRoomSettingsModal = store.getState().roomSettings.isShowRoomSettingsModal;
    dispatch(updateShowRoomSettingsModal(!isShowRoomSettingsModal));
  });
};

export default useKeyboardShortcuts;
