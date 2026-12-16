import React, { Suspense } from 'react';
import { Menu, MenuButton, MenuItems } from '@headlessui/react';
import { useTranslation } from 'react-i18next';

import { useAppSelector } from '../../../store';
import { FooterMenuIconSVG } from '../../../assets/Icons/FooterMenuIconSVG';
import AdminMenus from './menus/adminMenus';
import IconsInMenu from './menus/iconsInMenu';
import { isHybridMode } from '../../../helpers/nativeBridge';

import LockSettingsModal from '../modals/lockSettingsModal';
import RtmpModal from '../modals/rtmpModal';
import ManageWaitingRoom from '../../waiting-room';
import ExternalMediaPlayerModal from '../../external-media-player/modal';
import DisplayExternalLinkModal from '../../display-external-link/modal';
import TranslationTranscriptionSettingModal from '../../translation-transcription/settingModal';
import InsightsAiSettingsModal from '../../insights-ai';

const BreakoutRoom = React.lazy(() => import('../../breakout-room'));

interface MenusIconProps {
  isAdmin: boolean;
  dialogsOnly?: boolean;
}

const MenusIcon = ({ isAdmin, dialogsOnly }: MenusIconProps) => {
  const { t } = useTranslation();
  const showRtmpModal = useAppSelector((state) => state.bottomIconsActivity.showRtmpModal);

  const showExternalMediaPlayerModal = useAppSelector(
    (state) => state.bottomIconsActivity.showExternalMediaPlayerModal,
  );
  const showManageWaitingRoomModal = useAppSelector(
    (state) => state.bottomIconsActivity.showManageWaitingRoomModal,
  );
  const showManageBreakoutRoomModal = useAppSelector(
    (state) => state.bottomIconsActivity.showManageBreakoutRoomModal,
  );
  const showDisplayExternalLinkModal = useAppSelector(
    (state) => state.bottomIconsActivity.showDisplayExternalLinkModal,
  );
  const showLockSettingsModal = useAppSelector(
    (state) => state.bottomIconsActivity.showLockSettingsModal,
  );
  const showSpeechSettingsModal = useAppSelector(
    (state) => state.bottomIconsActivity.showSpeechSettingsModal,
  );
  const showInsightsAISettingsModal = useAppSelector(
    (state) => state.bottomIconsActivity.showInsightsAISettingsModal,
  );

  const isRecorder = useAppSelector((state) => !!state.session.currentUser?.isRecorder);
  const deviceType = useAppSelector((state) => state.session.userDeviceType);
  const roomMeta = useAppSelector((state) => state.session.currentRoom?.metadata);
  const roomFeatures = roomMeta?.roomFeatures;

  const hasAlwaysVisibleExtraItems =
    !!roomFeatures?.pollsFeatures?.isActive ||
    !!roomFeatures?.insightsFeatures?.transcriptionFeatures?.isEnabled ||
    !!roomFeatures?.insightsFeatures?.aiFeatures?.aiTextChatFeatures?.isEnabled;

  const hasAlwaysVisibleMenuItems = isAdmin || hasAlwaysVisibleExtraItems;

  const isMobileOrTablet = deviceType === 'mobile' || deviceType === 'tablet';
  const hasNarrowScreenShare =
    !!roomFeatures?.allowScreenShare && !(isMobileOrTablet && !isHybridMode());
  const hasNarrowInvite = !isRecorder;

  const menuVisibilityClass = hasAlwaysVisibleMenuItems
    ? 'flex'
    : hasNarrowScreenShare
      ? 'flex md:hidden'
      : hasNarrowInvite
        ? 'flex sm:hidden'
        : 'hidden';

  const adminDividerClass = hasAlwaysVisibleExtraItems
    ? ''
    : hasNarrowScreenShare
      ? 'md:hidden'
      : hasNarrowInvite
        ? 'sm:hidden'
        : 'hidden';

  return (
    <>
      {!dialogsOnly && menuVisibilityClass !== 'hidden' && (
        <div className={`menu relative z-10 footer-main-menu items-center ${menuVisibilityClass}`}>
          <Menu>
            {({ open }) => (
              <div className="flex items-center">
                <MenuButton
                  aria-label={t('footer.icons.menu').toString()}
                  className={`footer-menu relative footer-icon cursor-pointer flex flex-col items-center justify-center min-w-[36px] sm:min-w-[44px] md:min-w-[56px] 3xl:min-w-[64px] h-[42px] md:h-[48px] 3xl:h-[54px] px-1 sm:px-1.5 md:px-2 rounded-lg transition-colors duration-150 focus-ring hover:bg-Gray-100 dark:hover:bg-white/10 text-Gray-900 dark:text-gray-200 ${open ? 'bg-Blue2-50 text-primary-color dark:bg-white/15 dark:text-white' : ''}`}
                >
                  <span className="flex items-center justify-center h-5 w-5">
                    <FooterMenuIconSVG />
                  </span>
                  <span className="footer-icon-label hidden md:block text-[11px] 3xl:text-xs leading-tight mt-1 whitespace-nowrap">
                    {t('footer.labels.more')}
                  </span>
                </MenuButton>
                <MenuItems
                  unmount={false}
                  anchor="top end"
                  transition
                  className="z-9999 w-[260px] overflow-x-hidden shadow-dropdown-menu rounded-xl border border-Gray-200 dark:border-white/10 bg-white dark:bg-dark-secondary2 p-2 focus:outline-hidden focus-ring [--anchor-gap:10px] transition ease-out data-[closed]:scale-95 data-[closed]:opacity-0 data-[enter]:duration-200 data-[leave]:duration-150"
                  id="footer-menu"
                >
                  {isAdmin && <AdminMenus />}
                  {isAdmin && adminDividerClass !== 'hidden' && (
                    <div
                      className={`divider h-px w-full bg-Gray-100 dark:bg-white/10 my-1.5 last-one ${adminDividerClass}`}
                    ></div>
                  )}
                  <IconsInMenu />
                </MenuItems>
              </div>
            )}
          </Menu>
        </div>
      )}
      {showLockSettingsModal && <LockSettingsModal />}
      {showRtmpModal && <RtmpModal />}
      {showExternalMediaPlayerModal && <ExternalMediaPlayerModal />}
      {showManageWaitingRoomModal && <ManageWaitingRoom />}
      {showManageBreakoutRoomModal && (
        <Suspense fallback={null}>
          <BreakoutRoom />
        </Suspense>
      )}
      {showDisplayExternalLinkModal && <DisplayExternalLinkModal />}
      {showSpeechSettingsModal && <TranslationTranscriptionSettingModal />}
      {showInsightsAISettingsModal && <InsightsAiSettingsModal />}
    </>
  );
};

export default MenusIcon;
