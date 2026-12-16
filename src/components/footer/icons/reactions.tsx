import { useCallback, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Popover, PopoverButton, PopoverPanel } from '@headlessui/react';
import {
  AnalyticsEvents,
  AnalyticsEventType,
  DataMsgBodyType,
  NatsMsgClientToServerEvents,
  NatsMsgClientToServerSchema,
} from 'plugnmeet-protocol-js';
import { create } from '@bufbuild/protobuf';
import clsx from 'clsx';

import { store, useAppDispatch, useAppSelector } from '../../../store';
import { getNatsConn } from '../../../helpers/nats';
import { addReaction, REACTION_EMOJIS } from '../../../store/slices/reactionsSlice';
import { ReactionsIconSVG } from '../../../assets/Icons/ReactionsIconSVG';
import { HandsIconSVG } from '../../../assets/Icons/HandsIconSVG';

import { Icon } from '../../mobile-meeting/icons';

const ReactionsIcon = ({ handOnly }: { handOnly?: boolean }) => {
  const { t } = useTranslation();
  const conn = getNatsConn();
  const dispatch = useAppDispatch();

  const { allowReactions, allowRaiseHand, showTooltip, currentUser } = useMemo(() => {
    const session = store.getState().session;
    return {
      allowReactions: session.currentRoom.metadata?.roomFeatures?.allowReactions !== false,
      allowRaiseHand: session.currentRoom.metadata?.roomFeatures?.allowRaiseHand !== false,
      showTooltip: session.userDeviceType === 'desktop',
      currentUser: session.currentUser,
    };
  }, []);

  const canReact = useAppSelector(
    (state) => allowReactions && !state.session.currentUser?.metadata?.lockSettings?.lockReactions,
  );
  const isActiveRaisehand = useAppSelector((state) => state.bottomIconsActivity.isActiveRaisehand);

  const sendReaction = useCallback(
    (emoji: string) => {
      const conn = getNatsConn();
      if (!conn) {
        return;
      }
      const msg = {
        id: `${currentUser?.userId}-${Date.now()}`,
        emoji,
        fromUserId: currentUser?.userId ?? '',
        fromName: currentUser?.name ?? '',
        createdAt: Date.now(),
      };

      void conn.sendDataMessage(DataMsgBodyType.REACTION, JSON.stringify(msg));
      dispatch(addReaction(msg));

      conn.sendAnalyticsData(
        AnalyticsEvents.ANALYTICS_EVENT_USER_REACTION,
        AnalyticsEventType.USER,
        undefined,
        undefined,
        '1',
      );
    },
    [dispatch, currentUser],
  );

  const toggleRaiseHand = useCallback(() => {
    const data = create(NatsMsgClientToServerSchema, {});
    if (!isActiveRaisehand) {
      data.event = NatsMsgClientToServerEvents.REQ_RAISE_HAND;
      data.msg = t('footer.notice.has-raised-hand', {
        user: conn.userName,
      }).toString();
    } else {
      data.event = NatsMsgClientToServerEvents.REQ_LOWER_HAND;
    }
    conn.sendMessageToSystemWorker(data);
  }, [isActiveRaisehand, conn, t]);

  if (handOnly)
    return allowRaiseHand ? (
      <button
        type="button"
        className="mm-item"
        aria-pressed={isActiveRaisehand}
        onClick={toggleRaiseHand}
      >
        <Icon name="hand" />
        {isActiveRaisehand ? '放下手' : '举手'}
      </button>
    ) : null;

  if (!canReact && !allowRaiseHand) {
    return null;
  }

  const tooltipText = isActiveRaisehand
    ? t('footer.icons.lower-hand')
    : t('footer.icons.raise-hand');

  // classic raise-hand button: alone at all widths when reactions are
  // unavailable, or shown at md+ next to the reactions popover otherwise
  const raiseHandButton = (extraClasses?: string) => (
    <button
      type="button"
      className={clsx(
        'raise-hand relative footer-icon cursor-pointer flex flex-col items-center justify-center min-w-[36px] sm:min-w-[44px] md:min-w-[56px] 3xl:min-w-[64px] h-[42px] md:h-[48px] 3xl:h-[54px] px-1 sm:px-1.5 md:px-2 rounded-lg transition-colors duration-150 focus-ring hover:bg-Gray-100 dark:hover:bg-white/10 text-Gray-900 dark:text-gray-200',
        extraClasses,
        {
          'has-tooltip': showTooltip,
          'bg-Blue2-50 text-primary-color dark:bg-white/15 dark:text-amber-400': isActiveRaisehand,
        },
      )}
      onClick={toggleRaiseHand}
      aria-label={tooltipText.toString()}
    >
      <span className="tooltip">{tooltipText}</span>
      <span className="flex items-center justify-center h-5 w-5">
        <HandsIconSVG classes={'h-[18px] 3xl:h-5 w-auto'} />
      </span>
      <span className="footer-icon-label hidden md:block text-[11px] 3xl:text-xs leading-tight mt-1 whitespace-nowrap">
        {isActiveRaisehand ? t('footer.labels.lower-hand') : t('footer.labels.raise-hand')}
      </span>
    </button>
  );

  if (!canReact) {
    return raiseHandButton();
  }

  return (
    <>
      <Popover className="reactions relative footer-icon flex items-center h-[42px] md:h-[48px] 3xl:h-[54px]">
        {({ open }) => (
          <>
            <PopoverButton
              className={clsx(
                'relative cursor-pointer flex flex-col items-center justify-center min-w-[36px] sm:min-w-[44px] md:min-w-[56px] 3xl:min-w-[64px] h-full px-1 sm:px-1.5 md:px-2 rounded-lg transition-colors duration-150 outline-none focus-ring hover:bg-Gray-100 dark:hover:bg-white/10 text-Gray-900 dark:text-gray-200',
                {
                  'has-tooltip': showTooltip,
                  'bg-Blue2-50 text-primary-color dark:bg-white/15 dark:text-white':
                    open || isActiveRaisehand,
                },
              )}
              aria-label={t('footer.icons.reactions').toString()}
            >
              <span className="tooltip">{t('footer.icons.reactions')}</span>
              <span className="flex items-center justify-center h-5 w-5">
                <ReactionsIconSVG classes={'h-[18px] 3xl:h-5 w-auto'} />
              </span>
              <span className="footer-icon-label hidden md:block text-[11px] 3xl:text-xs leading-tight mt-1 whitespace-nowrap">
                {t('footer.labels.reactions')}
              </span>
            </PopoverButton>

            <PopoverPanel
              transition
              className="absolute bottom-full start-1/2 ltr:-translate-x-1/2 rtl:translate-x-1/2 mb-3 z-50 transition ease-out data-[closed]:scale-95 data-[closed]:opacity-0 data-[enter]:duration-200 data-[leave]:duration-150"
            >
              <div className="flex flex-col gap-2 p-2 rounded-xl bg-white dark:bg-dark-secondary2 border border-Gray-200 dark:border-white/10 shadow-lg">
                {canReact && (
                  <div className="flex items-center gap-1">
                    {REACTION_EMOJIS.map((emoji) => (
                      <button
                        key={emoji}
                        type="button"
                        aria-label={emoji}
                        className="w-9 h-9 3xl:w-10 3xl:h-10 flex items-center justify-center text-xl 3xl:text-2xl rounded-full hover:bg-Gray-50 dark:hover:bg-white/10 transition-transform duration-150 hover:scale-125 cursor-pointer focus-ring"
                        onClick={() => sendReaction(emoji)}
                      >
                        {emoji}
                      </button>
                    ))}
                  </div>
                )}

                {allowRaiseHand && (
                  <button
                    type="button"
                    onClick={toggleRaiseHand}
                    className={clsx(
                      'w-full flex items-center justify-center gap-2 h-9 3xl:h-10 px-3 rounded-lg border text-sm font-medium whitespace-nowrap cursor-pointer transition-colors duration-150 focus-ring md:hidden',
                      isActiveRaisehand
                        ? 'bg-Blue2-50 dark:bg-white/15 border-Blue2-500 text-Blue2-700 dark:text-white'
                        : 'bg-white dark:bg-dark-primary border-Gray-200 dark:border-white/10 text-Gray-950 dark:text-dark-text hover:bg-Gray-50 dark:hover:bg-white/10',
                    )}
                  >
                    <span aria-hidden>✋</span>
                    {isActiveRaisehand
                      ? t('footer.icons.lower-hand')
                      : t('footer.icons.raise-hand')}
                  </button>
                )}
              </div>
            </PopoverPanel>
          </>
        )}
      </Popover>

      {allowRaiseHand && raiseHandButton('hidden md:flex')}
    </>
  );
};

export default ReactionsIcon;
