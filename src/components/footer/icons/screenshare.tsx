import React from 'react';
import { useTranslation } from 'react-i18next';
import clsx from 'clsx';

import { ShareScreenIconSVG } from '../../../assets/Icons/ShareScreenIconSVG';
import useScreenshare from './hooks/useScreenshare';

const ScreenshareIcon = () => {
  const { t } = useTranslation();
  const {
    isScreenShareAllowed,
    isMobileOrTablet,
    showTooltip,
    hybrid,
    nativeAvailable,
    isActiveShare,
    isLocked,
    toggleScreenShare,
  } = useScreenshare();

  const text = () => {
    if (hybrid && !nativeAvailable) {
      return t('footer.icons.native-publisher-unavailable');
    }
    if (isActiveShare) {
      return t('footer.icons.stop-screen-sharing');
    } else if (!isActiveShare && !isLocked) {
      return t('footer.icons.start-screen-sharing');
    } else if (isLocked) {
      return t('footer.icons.screen-sharing-locked');
    }
  };

  const label = isActiveShare ? t('footer.labels.stop-share') : t('footer.labels.share-screen');

  const wrapperClasses = clsx(
    'share-screen hidden md:flex flex-col items-center justify-center relative footer-icon cursor-pointer min-w-[56px] 3xl:min-w-[64px] h-[48px] 3xl:h-[54px] px-2 rounded-lg transition-colors duration-150 focus-ring hover:bg-Gray-100 dark:hover:bg-white/10',
    {
      'has-tooltip': showTooltip,
      'bg-Green-100/20 dark:bg-[#28C76F]/15 text-[#28C76F]': isActiveShare && !isLocked,
      'text-[#28C76F]': !isActiveShare && !isLocked,
      'text-Red-400 cursor-not-allowed opacity-70': isLocked,
      'cursor-not-allowed opacity-50': hybrid && !nativeAvailable && !isLocked,
    },
  );

  if (!isScreenShareAllowed) {
    return null;
  }

  if (isMobileOrTablet && !hybrid) {
    return null;
  }

  return (
    <button
      type="button"
      className={wrapperClasses}
      onClick={toggleScreenShare}
      aria-label={text()?.toString()}
    >
      <span className="tooltip">{text()}</span>
      <span className="relative flex items-center justify-center h-5 w-5">
        <ShareScreenIconSVG classes="w-auto h-[18px] 3xl:h-5" />
        {!isActiveShare && isLocked && (
          <span className="add absolute -top-1 -end-1.5 z-10 scale-90">
            <i className="pnm-lock primaryColor" />
          </span>
        )}
      </span>
      <span className="footer-icon-label text-[11px] 3xl:text-xs leading-tight mt-1 whitespace-nowrap text-Gray-900 dark:text-gray-200">
        {label}
      </span>
    </button>
  );
};

export default ScreenshareIcon;
