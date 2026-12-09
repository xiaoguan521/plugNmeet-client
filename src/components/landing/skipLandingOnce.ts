import { getConfigValue } from '../../helpers/utils';

/**
 * One-shot flag for room switches (breakout room / back to main room): the next
 * page load connects straight away instead of showing the landing page again.
 */
export const SKIP_LANDING_ONCE_KEY = 'pnm_skip_landing_once';

export const setSkipLandingOnce = () => {
  try {
    sessionStorage.setItem(SKIP_LANDING_ONCE_KEY, '1');
  } catch {
    // Ignore storage access errors in restricted environments.
  }
};

/** Reads the flag without consuming it (the value is removed by consumeSkipLandingOnce). */
export const hasSkipLandingOnce = (): boolean => {
  try {
    return sessionStorage.getItem(SKIP_LANDING_ONCE_KEY) === '1';
  } catch {
    return false;
  }
};

export const consumeSkipLandingOnce = (): boolean => {
  const skip = hasSkipLandingOnce();
  if (skip) {
    try {
      sessionStorage.removeItem(SKIP_LANDING_ONCE_KEY);
    } catch {
      // Ignore storage access errors in restricted environments.
    }
  }
  return skip;
};

export interface ISkipLandingCheckInput {
  isRecorder?: boolean;
  waitingRoomActive?: boolean;
  waitForApproval?: boolean;
}

/**
 * Determines whether the landing (device setup) page should be skipped on mount.
 * Consumes any one-shot flag unconditionally so stale flags never leak across joins.
 * Recorders and waiting-room users always keep the landing/waiting view.
 */
export const shouldSkipLandingPage = ({
  isRecorder,
  waitingRoomActive,
  waitForApproval,
}: ISkipLandingCheckInput): boolean => {
  const skipOnce = consumeSkipLandingOnce();

  if (isRecorder || waitingRoomActive || waitForApproval) {
    return false;
  }

  return getConfigValue<boolean>('disableLandingPage', false, 'DISABLE_LANDING_PAGE') || skipOnce;
};
