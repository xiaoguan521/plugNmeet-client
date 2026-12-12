import React, { useCallback, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import clsx from 'clsx';

import { store, useAppDispatch, useAppSelector } from '../../../store';
import { participantsSelector } from '../../../store/slices/participantSlice';
import { ParticipantsIconSVG } from '../../../assets/Icons/ParticipantsIconSVG';
import { setActiveSidePanel } from '../../../store/slices/bottomIconsActivitySlice';

const ParticipantIcon = () => {
  const dispatch = useAppDispatch();
  const { t } = useTranslation();
  const { showTooltip } = useMemo(() => {
    const session = store.getState().session;
    return {
      showTooltip: session.userDeviceType === 'desktop',
    };
  }, []);

  const isActiveParticipantsPanel = useAppSelector(
    (state) => state.bottomIconsActivity.activeSidePanel === 'PARTICIPANTS',
  );
  const participantsTotal = useAppSelector(participantsSelector.selectTotal);

  const toggleParticipantsPanel = useCallback(() => {
    dispatch(setActiveSidePanel('PARTICIPANTS'));
  }, [dispatch]);

  const wrapperClasses = clsx(
    'participants relative footer-icon cursor-pointer flex flex-col items-center justify-center min-w-[36px] sm:min-w-[44px] md:min-w-[56px] 3xl:min-w-[64px] h-[42px] md:h-[48px] 3xl:h-[54px] px-1 sm:px-1.5 md:px-2 rounded-lg transition-colors duration-150 focus-ring hover:bg-Gray-100 dark:hover:bg-white/10 text-Gray-900 dark:text-gray-200',
    {
      'has-tooltip': showTooltip,
      'bg-Blue2-50 text-primary-color dark:bg-white/15 dark:text-white': isActiveParticipantsPanel,
    },
  );

  const tooltipText = isActiveParticipantsPanel
    ? t('footer.icons.hide-users-list')
    : t('footer.icons.show-users-list');

  return (
    <button
      type="button"
      className={wrapperClasses}
      onClick={toggleParticipantsPanel}
      aria-label={tooltipText.toString()}
    >
      <span className="tooltip">{tooltipText}</span>
      <span className="relative flex items-center justify-center h-5 w-5">
        <ParticipantsIconSVG />
        <span className="md:hidden unseen-message-count bg-primary-color min-w-[16px] h-4 px-1 rounded-full text-[10px] text-white absolute -top-1.5 -end-2 flex justify-center items-center">
          {participantsTotal}
        </span>
      </span>
      <span className="footer-icon-label hidden md:block text-[11px] 3xl:text-xs leading-tight mt-1 whitespace-nowrap">
        {t('footer.labels.participants')}({participantsTotal})
      </span>
    </button>
  );
};

export default ParticipantIcon;
