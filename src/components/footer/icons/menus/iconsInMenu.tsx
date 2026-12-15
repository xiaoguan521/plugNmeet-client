import React, { useCallback, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { store, useAppDispatch, useAppSelector } from '../../../../store';
import {
  setActiveSidePanel,
  updateDisplaySpeechSettingOptionsModal,
  updateIsActiveInsightsAiTextChat,
} from '../../../../store/slices/bottomIconsActivitySlice';
import { PollsIconSVG } from '../../../../assets/Icons/PollsIconSVG';
import { SpeechIconSVG } from '../../../../assets/Icons/SpeechIconSVG';
import { AiIconSVG } from '../../../../assets/Icons/AiIconSVG';
import { ShareScreenIconSVG } from '../../../../assets/Icons/ShareScreenIconSVG';
import { UserPlusIconSVG } from '../../../../assets/Icons/UserPlusIconSVG';
import InviteParticipantModal from '../../../participants/inviteParticipantModal';
import useScreenshare from '../hooks/useScreenshare';
import MenuItemHelper from './menuItemHelper';

const IconsInMenu = () => {
  const { t } = useTranslation();
  const dispatch = useAppDispatch();
  const {
    isScreenShareAllowed,
    isMobileOrTablet,
    hybrid,
    isActiveShare,
    isLocked: isScreenShareLocked,
    toggleScreenShare,
  } = useScreenshare();

  const [showInviteModal, setShowInviteModal] = useState(false);

  const isRecorder = useMemo(() => !!store.getState().session.currentUser?.isRecorder, []);

  const isActivePoll = useAppSelector(
    (state) => state.session.currentRoom.metadata?.roomFeatures?.pollsFeatures?.isActive,
  );
  const isActivePollsPanel = useAppSelector(
    (state) => state.bottomIconsActivity.activeSidePanel === 'POLLS',
  );
  const togglePollsPanel = useCallback(() => {
    dispatch(setActiveSidePanel('POLLS'));
  }, [dispatch]);

  const isActiveDisplaySpeechSettingOptionsModal = useAppSelector(
    (state) => state.bottomIconsActivity.showSpeechSettingOptionsModal,
  );
  const isEnabledTranscription = useAppSelector(
    (state) =>
      !!state.session.currentRoom.metadata?.roomFeatures?.insightsFeatures?.transcriptionFeatures
        ?.isEnabled,
  );
  const toggleSpeechSettingOptionsModal = useCallback(() => {
    dispatch(updateDisplaySpeechSettingOptionsModal(!isActiveDisplaySpeechSettingOptionsModal));
  }, [dispatch, isActiveDisplaySpeechSettingOptionsModal]);

  const isEnabledAiTextChat = useAppSelector(
    (state) =>
      !!state.session.currentRoom.metadata?.roomFeatures?.insightsFeatures?.aiFeatures
        ?.aiTextChatFeatures?.isEnabled,
  );
  const isActiveAiTextChat = useAppSelector(
    (state) => state.bottomIconsActivity.isActiveInsightsAiTextChat,
  );
  const toggleAiTextChatPanel = useCallback(() => {
    dispatch(updateIsActiveInsightsAiTextChat(!isActiveAiTextChat));
  }, [dispatch, isActiveAiTextChat]);

  return (
    <>
      {!isRecorder && (
        <MenuItemHelper
          onClick={() => setShowInviteModal(true)}
          icon={<UserPlusIconSVG classes="w-auto h-4" />}
          text={t('left-panel.invite.open')}
          customClass="sm:hidden"
        />
      )}
      {isScreenShareAllowed && !(isMobileOrTablet && !hybrid) && (
        <MenuItemHelper
          onClick={toggleScreenShare}
          icon={<ShareScreenIconSVG classes="w-auto h-4" />}
          text={
            isScreenShareLocked
              ? t('footer.icons.screen-sharing-locked')
              : isActiveShare
                ? t('footer.icons.stop-screen-sharing')
                : t('footer.icons.start-screen-sharing')
          }
          isActive={isActiveShare}
          customClass="md:hidden"
        />
      )}
      {isActivePoll && (
        <MenuItemHelper
          onClick={togglePollsPanel}
          icon={<PollsIconSVG classes="" />}
          text={
            isActivePollsPanel
              ? t('footer.icons.hide-polls-panel')
              : t('footer.icons.show-polls-panel')
          }
          isActive={isActivePollsPanel}
        />
      )}
      {isEnabledTranscription && (
        <MenuItemHelper
          onClick={toggleSpeechSettingOptionsModal}
          icon={<SpeechIconSVG classes="w-auto" />}
          text={
            isActiveDisplaySpeechSettingOptionsModal
              ? t('footer.icons.hide-translation-settings')
              : t('footer.icons.show-translation-settings')
          }
          isActive={isActiveDisplaySpeechSettingOptionsModal}
        />
      )}
      {isEnabledAiTextChat && (
        <MenuItemHelper
          onClick={toggleAiTextChatPanel}
          icon={<AiIconSVG classes="w-auto" />}
          text={
            isActiveAiTextChat
              ? t('footer.icons.hide-ai-chat-panel')
              : t('footer.icons.show-ai-chat-panel')
          }
          isActive={isActiveAiTextChat}
        />
      )}
      {!isRecorder && showInviteModal && (
        <InviteParticipantModal onClose={() => setShowInviteModal(false)} />
      )}
    </>
  );
};

export default IconsInMenu;
