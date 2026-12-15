import React, { useCallback, useMemo } from 'react';
import { useTranslation } from 'react-i18next';

import { store, useAppDispatch } from '../../../../store';
import useMuteAll from './hooks/useMuteAll';
import {
  updateDisplayInsightsAISettingsModal,
  updateDisplaySpeechSettingsModal,
  updateShowLockSettingsModal,
  updateShowManageWaitingRoomModal,
} from '../../../../store/slices/bottomIconsActivitySlice';
import { SpeechIconSVG } from '../../../../assets/Icons/SpeechIconSVG';
import { RoomLockIconSVG } from '../../../../assets/Icons/RoomLockIconSVG';
import { AiIconSVG } from '../../../../assets/Icons/AiIconSVG';
import MenuItemHelper from './menuItemHelper';

const AdminMenus = () => {
  const dispatch = useAppDispatch();
  const { t } = useTranslation();

  const roomFeatures = useMemo(
    () => store.getState().session.currentRoom?.metadata?.roomFeatures,
    [],
  );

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
    </>
  );
};

export default AdminMenus;
