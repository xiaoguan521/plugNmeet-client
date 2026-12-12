import React, { useCallback, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import clsx from 'clsx';

import { store } from '../../../store';
import { canInviteParticipants } from '../../participants/inviteService';
import InviteParticipantModal from '../../participants/inviteParticipantModal';
import { UserPlusIconSVG } from '../../../assets/Icons/UserPlusIconSVG';

const InviteIcon = () => {
  const { t } = useTranslation();
  const [showInviteModal, setShowInviteModal] = useState<boolean>(false);

  const { canInvite, showTooltip } = useMemo(() => {
    const session = store.getState().session;
    const isAdmin = !!session.currentUser?.metadata?.isAdmin;
    return {
      canInvite: canInviteParticipants(isAdmin),
      showTooltip: session.userDeviceType === 'desktop',
    };
  }, []);

  const closeModal = useCallback(() => {
    setShowInviteModal(false);
  }, []);

  if (!canInvite) {
    return null;
  }

  const label = t('footer.labels.invite');
  const tooltipText = t('left-panel.invite.open');

  return (
    <>
      <button
        type="button"
        onClick={() => setShowInviteModal(true)}
        aria-label={tooltipText.toString()}
        className={clsx(
          'invite-btn relative footer-icon cursor-pointer hidden sm:flex flex-col items-center justify-center min-w-[40px] md:min-w-[56px] 3xl:min-w-[64px] h-[42px] md:h-[48px] 3xl:h-[54px] px-1 md:px-2 rounded-lg transition-colors duration-150 focus-ring hover:bg-Gray-100 dark:hover:bg-white/10 text-Gray-900 dark:text-gray-200',
          {
            'has-tooltip': showTooltip,
            'bg-Blue2-50 text-primary-color dark:bg-white/15 dark:text-white': showInviteModal,
          },
        )}
      >
        <span className="tooltip">{tooltipText}</span>
        <span className="flex items-center justify-center h-5 w-5">
          <UserPlusIconSVG classes="h-[18px] w-[18px] 3xl:h-5 3xl:w-5" />
        </span>
        <span className="footer-icon-label hidden md:block text-[11px] 3xl:text-xs leading-tight mt-1 whitespace-nowrap">
          {label}
        </span>
      </button>

      {showInviteModal && <InviteParticipantModal onClose={closeModal} />}
    </>
  );
};

export default InviteIcon;
