import React, { useCallback, useMemo } from 'react';
import { useTranslation } from 'react-i18next';

import { store, useAppDispatch } from '../../../../store';
import useSharedNotepad from './hooks/useSharedNotepad';
import useMuteAll from './hooks/useMuteAll';
import {
  updateDisplayInsightsAISettingsModal,
  updateDisplaySpeechSettingsModal,
  updateShowLockSettingsModal,
  updateShowManageBreakoutRoomModal,
  updateShowManageWaitingRoomModal,
} from '../../../../store/slices/bottomIconsActivitySlice';
import { SharedNotepadIconSVG } from '../../../../assets/Icons/SharedNotepadIconSVG';
import { SpeechIconSVG } from '../../../../assets/Icons/SpeechIconSVG';
import { BreakoutRoomIconSVG } from '../../../../assets/Icons/BreakoutRoomIconSVG';
import { RoomLockIconSVG } from '../../../../assets/Icons/RoomLockIconSVG';
import { AiIconSVG } from '../../../../assets/Icons/AiIconSVG';
import MenuItemHelper from './menuItemHelper';

const AdminMenus = () => {
  const dispatch = useAppDispatch();
  const { t } = useTranslation();

  const { roomFeatures, isBreakoutRoom } = useMemo(() => {
    const currentRoom = store.getState().session.currentRoom;
    return {
      roomFeatures: currentRoom?.metadata?.roomFeatures,
      isBreakoutRoom: !!currentRoom?.metadata?.isBreakoutRoom,
    };
  }, []);

  const { toggleSharedNotepad, sharedNotepadStatus } = useSharedNotepad();
  const { muteAllUsers } = useMuteAll();

  const openLockSettingsModal = useCallback(() => {
    dispatch(updateShowLockSettingsModal(true));
  }, [dispatch]);

  const openManageWaitingRoomModal = useCallback(() => {
    dispatch(updateShowManageWaitingRoomModal(true));
  }, [dispatch]);

  const openSpeechServiceSettingsModal = useCallback(() => {
    dispatch(updateDisplaySpeechSettingsModal(true));
  }, [dispatch]);

  const openManageBreakoutRoomModal = useCallback(() => {
    dispatch(updateShowManageBreakoutRoomModal(true));
  }, [dispatch]);

  const openInsightsAISettingsModal = useCallback(() => {
    dispatch(updateDisplayInsightsAISettingsModal(true));
  }, [dispatch]);

  const hasInsightsMenu =
    (roomFeatures?.insightsFeatures?.isAllow &&
      roomFeatures?.insightsFeatures?.aiFeatures?.isAllow) ||
    (roomFeatures?.insightsFeatures?.isAllow &&
      roomFeatures?.insightsFeatures?.transcriptionFeatures?.isAllow);

  return (
    <>
      {roomFeatures?.insightsFeatures?.isAllow &&
        roomFeatures?.insightsFeatures?.aiFeatures?.isAllow && (
          <MenuItemHelper
            onClick={openInsightsAISettingsModal}
            icon={<AiIconSVG classes="w-6" />}
            text={t('footer.menus.ai-settings')}
          />
        )}
      {roomFeatures?.insightsFeatures?.isAllow &&
        roomFeatures?.insightsFeatures?.transcriptionFeatures?.isAllow && (
          <MenuItemHelper
            onClick={openSpeechServiceSettingsModal}
            icon={<SpeechIconSVG classes="w-6" />}
            text={t('footer.menus.speech-to-text-settings')}
          />
        )}
      {hasInsightsMenu && (
        <div className="divider h-px w-full bg-Gray-100 dark:bg-white/10 my-1.5" />
      )}
      {roomFeatures?.sharedNotePadFeatures?.isAllow && (
        <>
          <MenuItemHelper
            onClick={toggleSharedNotepad}
            icon={<SharedNotepadIconSVG classes="" />}
            text={
              sharedNotepadStatus
                ? t('footer.menus.disable-shared-notepad')
                : t('footer.menus.enable-shared-notepad')
            }
            isActive={sharedNotepadStatus}
          />
          <div className="divider h-px w-full bg-Gray-100 dark:bg-white/10 my-1.5" />
        </>
      )}
      <MenuItemHelper
        onClick={muteAllUsers}
        icon={<i className="pnm-mic-mute" />}
        text={t('footer.menus.mute-all-users')}
      />
      <MenuItemHelper
        onClick={openLockSettingsModal}
        icon={<RoomLockIconSVG />}
        text={t('footer.menus.room-lock-settings')}
      />
      {roomFeatures?.waitingRoomFeatures?.isActive && (
        <MenuItemHelper
          onClick={openManageWaitingRoomModal}
          icon={<i className="pnm-waiting-room" />}
          text={t('footer.menus.manage-waiting-room')}
        />
      )}
      {!isBreakoutRoom && roomFeatures?.breakoutRoomFeatures?.isAllow && (
        <MenuItemHelper
          onClick={openManageBreakoutRoomModal}
          icon={<BreakoutRoomIconSVG classes="w-6 h-auto" />}
          text={t('footer.menus.manage-breakout-room')}
        />
      )}
    </>
  );
};

export default AdminMenus;
