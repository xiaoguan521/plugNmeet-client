import React, { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { Menu, MenuButton } from '@headlessui/react';
import { useTranslation } from 'react-i18next';

import { store, useAppSelector } from '../../store';
import HeaderMenus from './menus';
import VolumeControl from './volumeControl';

const RoomSettings = lazy(() => import('./room-settings'));
const KeyboardShortcuts = lazy(() => import('./keyboardShortcuts'));
const ExportHub = lazy(() => import('../export-hub'));
import DurationView from './durationView';
import HeaderLogo from './headerLogo';
import { getNatsConn } from '../../helpers/nats';
import { isDefaultEnglishRoomTitle, isValidHttpUrl } from '../../helpers/utils';
import { requestCloseDesktopMeetingWindow } from '../../helpers/hooks/useLeaveGuard';
import { notifyHostVoluntaryLeave } from '../participants/inviteService';
import { HeaderMenuIcon } from '../../assets/Icons/HeaderMenuIcon';
import UserNotifications from '../user-notifications';
import ConnectionStatus from './connectionStatus';
import MediaDegradationBanner from './mediaDegradationBanner';
import ConfirmationModal from '../../helpers/ui/confirmationModal';
import BackToMainBtn from '../breakout-room/backToMainBtn';
import { APP_LAYOUT_CLASSES } from '../../helpers/dimensions';
import { UserDeviceType } from '../../store/slices/interfaces/session';
import { useMobileOrientationToggle } from '../../helpers/hooks/useMobileOrientation';
import { RotateScreenIconSVG } from '../../assets/Icons/RotateScreenIconSVG';
import NativeHeaderControls from './nativeControls';
import { sendNativeControl, useSupportsNativeMinimize } from '../../helpers/nativeBridge/controls';

const Header = () => {
  const roomTitle = useAppSelector((state) => state.session.currentRoom.metadata?.roomTitle);
  const isActiveRecording = useAppSelector((state) => state.session.isActiveRecording);
  const userDeviceType = useAppSelector((state) => state.session.userDeviceType);
  const isShowRoomSettingsModal = useAppSelector(
    (state) => state.roomSettings.isShowRoomSettingsModal,
  );
  const isShowKeyboardShortcuts = useAppSelector(
    (state) => state.roomSettings.isShowKeyboardShortcuts,
  );
  const isRecorder = store.getState().session.currentUser?.isRecorder;
  const isMobile = userDeviceType === UserDeviceType.MOBILE;
  const canMinimize = useSupportsNativeMinimize();
  const { isForcedLandscape, toggleOrientation } = useMobileOrientationToggle();

  const { t } = useTranslation();
  const [title, setTitle] = useState<string>('');
  const [showModal, setShowModal] = useState<boolean>(false);
  const [modalText, setModalText] = useState('');
  const [onConfirm, setOnConfirm] = useState<() => void>(() => () => {});
  const [showExportHub, setShowExportHub] = useState<boolean>(false);

  useEffect(() => {
    const resolvedTitle = isDefaultEnglishRoomTitle(roomTitle)
      ? t('header.default-room-title', { defaultValue: '视频会议' })
      : (roomTitle?.trim() ?? '');
    setTitle(resolvedTitle);
    document.title = resolvedTitle;
  }, [roomTitle, t]);

  const handleLogout = useCallback(() => {
    const confirm = async () => {
      const session = store.getState().session;
      if (
        session.currentUser?.metadata?.isAdmin &&
        !session.currentUser?.isRecorder &&
        session.token
      ) {
        await notifyHostVoluntaryLeave(session.token);
      }
      const conn = getNatsConn();
      const meta = session.currentRoom.metadata;
      const hasLogoutUrl = !!(meta?.logoutUrl && isValidHttpUrl(meta.logoutUrl));
      const allowBrowserClose =
        session.userDeviceType === UserDeviceType.DESKTOP &&
        !session.currentUser?.isRecorder &&
        !meta?.isBreakoutRoom &&
        !hasLogoutUrl;
      await conn.endSession('notifications.user-logged-out');
      requestCloseDesktopMeetingWindow({ allowBrowserClose });
    };
    setModalText(t('header.menus.alert.logout'));
    setOnConfirm(() => confirm);
    setShowModal(true);
  }, [t]);

  return (
    !isRecorder && (
      <>
        <header
          id="main-header"
          aria-label={t('header.aria-label').toString()}
          className={`relative z-99999 px-2 md:px-4 ${APP_LAYOUT_CLASSES.headerHeight} py-1 md:py-0 flex flex-nowrap items-center justify-between bg-white dark:bg-dark-primary transition-transform border-b border-Gray-200 dark:border-white/10`}
        >
          <div className="left relative z-20 flex items-center gap-2 md:gap-2.5 lg:gap-4 shrink-0 justify-start">
            <HeaderLogo />
          </div>
          <div className="middle flex-1 min-w-0 flex items-center justify-center z-10 order-2 py-0.5 mx-1 sm:mx-2 gap-1.5 sm:gap-2">
            <h2 className="header-title text-xs sm:text-sm 3xl:text-base font-medium text-Gray-950 dark:text-gray-100 leading-tight text-center cursor-text truncate min-w-0">
              {title}
            </h2>
            {isActiveRecording && (
              <span className="shrink-0 inline-flex items-center gap-1 sm:gap-1.5 px-1.5 sm:px-2 py-0.5 rounded-full bg-[#F54A45]/15 border border-[#F54A45]/40 text-[#F54A45] text-[10px] sm:text-[11px] font-medium leading-none">
                <span className="w-1.5 h-1.5 rounded-full bg-[#F54A45] animate-pulse" />
                {t('footer.labels.recording')}
              </span>
            )}
          </div>
          <div className="right flex items-center justify-end relative shrink-0 gap-1 z-30 order-3">
            <BackToMainBtn />
            <DurationView />
            <NativeHeaderControls />
            {canMinimize && (
              <button
                type="button"
                onClick={() => sendNativeControl('MINIMIZE_MEETING')}
                aria-label="最小化会议"
                title="最小化"
                className="relative shrink-0 w-7 md:w-8 h-7 md:h-8 flex items-center justify-center rounded-lg cursor-pointer transition-colors text-gray-700 dark:text-gray-200 hover:bg-Gray-100 dark:hover:bg-white/10 focus-ring"
              >
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.9"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="w-4 h-4"
                >
                  <path d="M4 14h6v6M20 10h-6V4M14 10l7-7M3 21l7-7" />
                </svg>
              </button>
            )}
            {isMobile && (
              <button
                type="button"
                onClick={() => void toggleOrientation()}
                aria-label={
                  isForcedLandscape
                    ? t('footer.labels.switch-portrait').toString()
                    : t('footer.labels.switch-landscape').toString()
                }
                title={
                  isForcedLandscape
                    ? t('footer.labels.switch-portrait').toString()
                    : t('footer.labels.switch-landscape').toString()
                }
                className={`relative shrink-0 w-7 h-7 flex items-center justify-center rounded-lg cursor-pointer transition-colors hover:bg-Gray-100 dark:hover:bg-white/10 focus-ring ${
                  isForcedLandscape
                    ? 'text-primary-color bg-Blue2-50 dark:bg-white/15 dark:text-[#28C76F]'
                    : 'text-gray-700 dark:text-gray-200'
                }`}
              >
                <RotateScreenIconSVG />
              </button>
            )}
            <UserNotifications />
            <div className="hidden md:block">
              <ConnectionStatus />
            </div>
            <div className="hidden md:block">
              <VolumeControl />
            </div>
            <Menu>
              {({ open }) => (
                <div>
                  <MenuButton
                    className={`relative shrink-0 w-7 md:w-8 h-7 md:h-8 flex items-center justify-center rounded-lg cursor-pointer transition-colors hover:bg-Gray-100 dark:hover:bg-white/10 focus-ring ${open ? 'bg-Gray-100 dark:bg-white/15' : ''}`}
                    aria-label={t('header.menus.menu').toString()}
                  >
                    <div className="text-gray-700 dark:text-gray-200 cursor-pointer">
                      <HeaderMenuIcon />
                    </div>
                  </MenuButton>

                  <HeaderMenus
                    onOpenAlert={() => handleLogout()}
                    onOpenExportHub={() => setShowExportHub(true)}
                  />
                </div>
              )}
            </Menu>
          </div>
        </header>
        <MediaDegradationBanner />
        <ConfirmationModal
          show={showModal}
          onClose={() => setShowModal(false)}
          onConfirm={() => {
            onConfirm();
            setShowModal(false);
          }}
          title={t('header.menus.alert.confirm')}
          text={modalText}
        />
        {isShowRoomSettingsModal && (
          <Suspense fallback={null}>
            <RoomSettings />
          </Suspense>
        )}
        {isShowKeyboardShortcuts && (
          <Suspense fallback={null}>
            <KeyboardShortcuts />
          </Suspense>
        )}
        {showExportHub && (
          <Suspense fallback={null}>
            <ExportHub show={showExportHub} onClose={() => setShowExportHub(false)} />
          </Suspense>
        )}
      </>
    )
  );
};

export default React.memo(Header);
