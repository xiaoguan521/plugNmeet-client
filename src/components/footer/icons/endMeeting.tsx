import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { toast } from 'react-toastify';
import { useTranslation } from 'react-i18next';
import { create, fromBinary, toBinary } from '@bufbuild/protobuf';
import { CommonResponseSchema, RoomEndAPIReqSchema } from 'plugnmeet-protocol-js';
import clsx from 'clsx';
import RadioOptions from '../../../helpers/ui/radioOptions';

import { store, useAppSelector } from '../../../store';
import sendAPIRequest from '../../../helpers/api/plugNmeetAPI';
import { getNatsConn } from '../../../helpers/nats';
import { isValidHttpUrl } from '../../../helpers/utils';
import { UserDeviceType } from '../../../store/slices/interfaces/session';
import { requestCloseDesktopMeetingWindow } from '../../../helpers/hooks/useLeaveGuard';
import { notifyHostVoluntaryLeave } from '../../participants/inviteService';
import Modal from '../../../helpers/ui/modal';
import ConfirmationModal from '../../../helpers/ui/confirmationModal';
import { EndMeetingIconSVG } from '../../../assets/Icons/EndMeetingIconSVG';

import { MobileLeave } from '../../mobile-meeting/leave';

const EndMeetingButton = ({ mobile = false }: { mobile?: boolean }) => {
  const [isOpen, setIsOpen] = useState<boolean>(false);
  const [alertText, setAlertText] = useState<string>('');
  const [isBusy, setIsBusy] = useState<boolean>(false);
  const [selectedAction, setSelectedAction] = useState<'end' | 'leave'>('end');

  const { t } = useTranslation();
  const conn = getNatsConn();
  const { isAdmin, roomId, showTooltip } = useMemo(() => {
    const session = store.getState().session;
    return {
      isAdmin: session.currentUser?.metadata?.isAdmin,
      roomId: session.currentRoom.roomId,
      showTooltip: session.userDeviceType === 'desktop',
    };
  }, []);

  const open = useCallback(() => {
    if (isAdmin) {
      setAlertText(t('header.menus.alert.end').toString());
    } else {
      setAlertText(t('header.menus.alert.logout').toString());
    }

    setSelectedAction('end');
    setIsOpen(true);
  }, [isAdmin, t]);

  const shouldAutoCloseBrowserTab = useCallback(() => {
    const session = store.getState().session;
    const meta = session.currentRoom.metadata;
    const hasLogoutUrl = !!(meta?.logoutUrl && isValidHttpUrl(meta.logoutUrl));
    return (
      session.userDeviceType === UserDeviceType.DESKTOP &&
      !session.currentUser?.isRecorder &&
      !meta?.isBreakoutRoom &&
      !hasLogoutUrl
    );
  }, []);

  const handleLeave = useCallback(async () => {
    if (isBusy) {
      return;
    }
    setIsBusy(true);
    try {
      const session = store.getState().session;
      if (
        (mobile ? session.currentUser?.metadata?.isAdmin : isAdmin) &&
        !session.currentUser?.isRecorder &&
        session.token
      ) {
        await notifyHostVoluntaryLeave(session.token);
      }
      await conn.endSession('notifications.user-logged-out');
    } finally {
      setIsBusy(false);
      setIsOpen(false);
      requestCloseDesktopMeetingWindow({ allowBrowserClose: shouldAutoCloseBrowserTab() });
    }
    // oxlint-disable-next-line react/memo-dependencies
  }, [isBusy, isAdmin, conn, mobile, shouldAutoCloseBrowserTab]);

  const handleEndMeeting = useCallback(async () => {
    if (mobile && !store.getState().session.currentUser?.metadata?.isAdmin) return;
    if (isBusy) {
      return;
    }
    setIsBusy(true);

    const id = toast.loading(t('notifications.ending-session'), {
      type: 'info',
    });

    try {
      const body = create(RoomEndAPIReqSchema, {
        roomId: roomId,
      });
      const r = await sendAPIRequest(
        'endRoom',
        toBinary(RoomEndAPIReqSchema, body),
        false,
        'application/protobuf',
        'arraybuffer',
      );
      const res = fromBinary(CommonResponseSchema, new Uint8Array(r));
      if (!res.status) {
        toast.update(id, {
          render: t(res.msg),
          type: 'error',
          isLoading: false,
          autoClose: 3000,
        });
      } else {
        toast.dismiss(id);
        setIsOpen(false);
        await Promise.race([
          conn.endSession('notifications.room-disconnected-room-ended'),
          new Promise<void>((resolve) => setTimeout(resolve, 500)),
        ]);
        requestCloseDesktopMeetingWindow({ allowBrowserClose: shouldAutoCloseBrowserTab() });
      }
    } catch (err) {
      const errMsg = err instanceof Error && err.message ? err.message : t('notifications.error');
      toast.update(id, {
        render: errMsg,
        type: 'error',
        isLoading: false,
        autoClose: 3000,
      });
    } finally {
      setIsBusy(false);
    }
    // oxlint-disable-next-line react/memo-dependencies
  }, [isBusy, roomId, conn, t, mobile, shouldAutoCloseBrowserTab]);

  const isBreakoutRoom = useAppSelector(
    (state) => !!state.session.currentRoom.metadata?.isBreakoutRoom,
  );

  // Allow Electron SDK window close button ("×") to trigger this built-in Leave/End modal
  // instead of a raw browser unload prompt that skips endRoom / endSession cleanup.
  useEffect(() => {
    if (isBreakoutRoom || mobile) {
      return;
    }
    const handleDesktopCloseRequest = (event: Event) => {
      event.preventDefault();
      if (!isBusy) {
        open();
      }
    };
    window.addEventListener('pnm:request-close', handleDesktopCloseRequest);
    return () => {
      window.removeEventListener('pnm:request-close', handleDesktopCloseRequest);
    };
  }, [isBreakoutRoom, isBusy, open, mobile]);

  if (isBreakoutRoom) {
    return null;
  }

  if (mobile) {
    return <MobileLeave busy={isBusy} end={handleEndMeeting} leave={handleLeave} />;
  }

  const buttonClasses = clsx(
    'relative footer-icon cursor-pointer h-9 md:h-9 3xl:h-10 px-2.5 md:px-4 rounded-lg bg-[#F54A45] hover:bg-[#D9363E] text-white text-xs md:text-[13px] 3xl:text-sm font-medium flex items-center justify-center gap-1.5 transition-colors duration-150 whitespace-nowrap',
    {
      'focus-ring': true,
      'has-tooltip': showTooltip,
    },
  );

  const tooltipText = isAdmin ? t('header.menus.end') : t('header.menus.logout');
  const buttonLabel = isAdmin ? t('footer.labels.end-meeting') : t('footer.labels.leave-meeting');

  const renderAdminButtons = () => (
    <div className="flex items-center justify-end gap-2">
      <button
        type="button"
        disabled={isBusy}
        className={clsx(
          'h-10 px-5 flex items-center justify-center rounded-lg text-sm 3xl:text-base font-medium cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed transition-colors duration-150',
          {
            'text-white bg-Red-400 hover:bg-Red-600': selectedAction === 'end',
            'primary-button bg-primary-color hover:bg-Blue2-600 text-white':
              selectedAction === 'leave',
          },
        )}
        onClick={() => (selectedAction === 'end' ? handleEndMeeting() : handleLeave())}
      >
        {isBusy
          ? selectedAction === 'end'
            ? t('notifications.ending-session', { defaultValue: '正在结束...' })
            : t('header.menus.logout')
          : selectedAction === 'end'
            ? t('header.menus.end')
            : t('header.menus.logout')}
      </button>
      <button
        type="button"
        disabled={isBusy}
        className="h-10 px-5 w-28 flex items-center justify-center text-sm 3xl:text-base font-medium bg-Gray-50 hover:bg-Gray-100 dark:bg-dark-secondary2 dark:hover:bg-white/10 border border-Gray-300 dark:border-white/10 rounded-lg text-Gray-800 dark:text-white transition-colors duration-150 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
        onClick={() => setIsOpen(false)}
      >
        {t('cancel')}
      </button>
    </div>
  );

  const adminRadioOptions = [
    {
      id: 'end-meeting-option',
      value: 'end',
      label: t('header.menus.alert.end-for-everyone'),
      description: t('header.menus.alert.end-desc'),
      disabled: isBusy,
    },
    {
      id: 'leave-meeting-option',
      value: 'leave',
      label: t('header.menus.logout'),
      helpText: t('header.menus.alert.logout-desc'),
      disabled: isBusy,
    },
  ];

  return (
    <>
      <button
        type="button"
        className={buttonClasses}
        onClick={open}
        aria-label={tooltipText.toString()}
      >
        <span className="tooltip tooltip-right end-0">{tooltipText}</span>
        <span className="md:hidden flex items-center justify-center">
          <EndMeetingIconSVG />
        </span>
        <span className="hidden md:inline">{buttonLabel}</span>
      </button>

      {isAdmin ? (
        <Modal
          show={isOpen}
          onClose={() => setIsOpen(false)}
          title={t('header.menus.alert.leave-or-end-title')}
          renderButtons={renderAdminButtons}
        >
          <RadioOptions
            options={adminRadioOptions}
            name="end-meeting-choice"
            checked={selectedAction}
            onChange={(value: 'end' | 'leave') => setSelectedAction(value)}
          />
        </Modal>
      ) : (
        <ConfirmationModal
          show={isOpen}
          onClose={() => setIsOpen(false)}
          onConfirm={handleLeave}
          title={t('header.menus.alert.confirm')}
          text={alertText}
        />
      )}
    </>
  );
};

export default EndMeetingButton;
