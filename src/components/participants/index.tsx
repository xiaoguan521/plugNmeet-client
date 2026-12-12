import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import useVirtual from 'react-cool-virtual';

import ParticipantComponent from './participant';
import RemoveParticipantAlertModal, {
  IRemoveParticipantAlertModalData,
} from './removeParticipantAlertModal';
import RandomPickerModal from './randomPickerModal';
import InviteParticipantModal from './inviteParticipantModal';
import { canInviteParticipants } from './inviteService';
import { SearchIconSVG } from '../../assets/Icons/SearchIconSVG';
import { CloseIconSVG } from '../../assets/Icons/CloseIconSVG';
import { ShuffleIconSVG } from '../../assets/Icons/ShuffleIconSVG';
import { UserPlusIconSVG } from '../../assets/Icons/UserPlusIconSVG';
import useMuteAll from '../footer/icons/menus/hooks/useMuteAll';

import { store, useAppDispatch, useAppSelector } from '../../store';
import { selectVisibleParticipants } from '../../store/slices/participantSlice';
import { setActiveSidePanel } from '../../store/slices/bottomIconsActivitySlice';

const ParticipantsComponent = () => {
  const { t } = useTranslation();
  const dispatch = useAppDispatch();
  const [searchParticipant, setSearchParticipant] = useState<string>('');
  const [removeParticipantData, setRemoveParticipantData] =
    useState<IRemoveParticipantAlertModalData>();
  const [showRandomPicker, setShowRandomPicker] = useState<boolean>(false);
  const [showInviteModal, setShowInviteModal] = useState<boolean>(false);
  const [highlightedUserId, setHighlightedUserId] = useState<string>();
  const { muteAllUsers } = useMuteAll();

  const { currentUser, currentIsAdmin, currentUserUserId, allowViewOtherUsers, canInvite } =
    useMemo(() => {
      const session = store.getState().session;
      const currentUser = session.currentUser;
      const isAdmin = !!currentUser?.metadata?.isAdmin;
      return {
        currentUser,
        currentIsAdmin: isAdmin,
        currentUserUserId: currentUser?.userId,
        allowViewOtherUsers: !!session.currentRoom.metadata?.roomFeatures?.allowViewOtherUsersList,
        canInvite: canInviteParticipants(isAdmin),
      };
    }, []);

  const participants = useAppSelector((state) =>
    selectVisibleParticipants(
      state,
      currentIsAdmin,
      searchParticipant,
      allowViewOtherUsers,
      currentUserUserId,
    ),
  );

  const { outerRef, innerRef, items } = useVirtual({
    itemCount: participants.length,
  });

  const onOpenRemoveParticipantAlert = useCallback(
    (name: string, user_id: string, type: string) => {
      setRemoveParticipantData({
        name,
        userId: user_id,
        removeType: type,
      });
    },
    [],
  );

  const onCloseAlertModal = () => {
    setRemoveParticipantData(undefined);
  };

  const closePanel = () => {
    dispatch(setActiveSidePanel(null));
  };

  const closeRandomPicker = useCallback(() => {
    setShowRandomPicker(false);
    setHighlightedUserId(undefined);
  }, []);

  const closeInviteModal = useCallback(() => {
    setShowInviteModal(false);
  }, []);

  const closeBtnRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const timer = setTimeout(() => {
      closeBtnRef.current?.focus();
    }, 350);
    return () => clearTimeout(timer);
  }, []);

  const renderParticipant = useCallback(
    (index: number) => {
      if (!participants.length || typeof participants[index] === 'undefined') {
        return null;
      }
      const participant = participants[index];
      const isRemoteParticipant = currentUser?.userId !== participant.userId;

      return (
        <ParticipantComponent
          key={participant.userId}
          participant={participant}
          isRemoteParticipant={isRemoteParticipant}
          isHighlighted={participant.userId === highlightedUserId}
          openRemoveParticipantAlert={onOpenRemoveParticipantAlert}
          currentUser={currentUser}
        />
      );
    },
    [participants, currentUser, highlightedUserId, onOpenRemoveParticipantAlert],
  );

  return (
    <div className="side-panel-bg-color relative z-10 w-full bg-Gray-25 dark:bg-dark-primary border-s border-Gray-200 dark:border-white/10 h-full flex flex-col">
      <button
        ref={closeBtnRef}
        type="button"
        aria-label={t('close').toString()}
        className="absolute z-50 end-3 3xl:end-5 top-0 h-10 inline-flex items-center justify-center text-Gray-600 dark:text-gray-300 hover:text-Gray-950 dark:hover:text-white cursor-pointer focus-ring"
        onClick={closePanel}
      >
        <CloseIconSVG />
      </button>
      <div className="inner-wrapper relative z-20 w-full flex flex-col flex-1 min-h-0">
        <div className="top shrink-0 flex items-center h-10 px-3 3xl:px-5">
          <p className="min-w-0 truncate text-sm text-Gray-950 dark:text-white font-medium leading-tight">
            {t('left-panel.participants', {
              total: participants.length,
            })}
          </p>
          {(canInvite || currentIsAdmin) && (
            <div className="shrink-0 ms-auto me-8 md:me-7 flex items-center gap-1.5 md:gap-1">
              {canInvite && (
                <button
                  type="button"
                  aria-label={t('left-panel.invite.open').toString()}
                  title={t('left-panel.invite.open').toString()}
                  className="inline-flex items-center justify-center w-8 h-8 md:w-7 md:h-7 rounded-lg text-Gray-600 dark:text-gray-300 hover:bg-Gray-100 dark:hover:bg-white/10 transition-colors duration-150 cursor-pointer focus-ring"
                  onClick={() => setShowInviteModal(true)}
                >
                  <UserPlusIconSVG />
                </button>
              )}
              {currentIsAdmin && (
                <button
                  type="button"
                  aria-label={t('left-panel.picker.open').toString()}
                  title={t('left-panel.picker.open').toString()}
                  className="inline-flex items-center justify-center w-8 h-8 md:w-7 md:h-7 rounded-lg text-Gray-600 dark:text-gray-300 hover:bg-Gray-100 dark:hover:bg-white/10 transition-colors duration-150 cursor-pointer focus-ring"
                  onClick={() => setShowRandomPicker(true)}
                >
                  <ShuffleIconSVG />
                </button>
              )}
            </div>
          )}
        </div>
        <div className="search-participants-wrap shrink-0 h-[52px] flex items-center px-3 3xl:px-5 border-y border-Gray-200 dark:border-white/10">
          <div className="w-full relative">
            <div className="search-icon text-Gray-500 dark:text-gray-400 absolute top-1/2 -translate-y-1/2 start-3 3xl:start-4 pointer-events-none">
              <SearchIconSVG />
            </div>
            <input
              dir="auto"
              type="text"
              name="search-participants"
              id="search-participants"
              placeholder={t('left-panel.search-participant')}
              className="text-Gray-950 dark:text-white placeholder:text-Gray-500 dark:placeholder:text-gray-400 h-9 rounded-lg bg-white dark:bg-dark-secondary2 border border-Gray-200 dark:border-white/10 w-full ps-8 3xl:ps-10 outline-hidden focus-ring text-xs 3xl:text-sm"
              onChange={(e) => setSearchParticipant(e.target.value)}
            />
          </div>
        </div>

        <div ref={outerRef as any} className="scrollBar overflow-auto flex-1 min-h-0">
          <ul
            className="all-participants-wrap px-2 xl:px-3 3xl:px-5 list-none"
            ref={innerRef as any}
          >
            {items.map(({ index, measureRef }) => (
              <li
                key={index}
                ref={measureRef}
                className="w-full list-none min-h-[40px] 3xl:min-h-[52px] py-1 flex items-center"
              >
                {renderParticipant(index)}
              </li>
            ))}
          </ul>
        </div>

        {(currentIsAdmin || canInvite) && (
          <div className="shrink-0 px-3 3xl:px-5 py-2.5 border-t border-Gray-200 dark:border-white/10 flex items-center gap-2 bg-white dark:bg-dark-primary">
            {currentIsAdmin && (
              <button
                type="button"
                onClick={muteAllUsers}
                className="flex-1 h-8 px-3 rounded-lg text-xs font-medium bg-Gray-100 hover:bg-Gray-200 dark:bg-dark-secondary2 dark:hover:bg-white/15 text-Gray-900 dark:text-gray-100 border border-Gray-200 dark:border-white/10 transition-colors duration-150 cursor-pointer focus-ring whitespace-nowrap"
              >
                {t('footer.labels.mute-all')}
              </button>
            )}
            {canInvite && (
              <button
                type="button"
                onClick={() => setShowInviteModal(true)}
                className="flex-1 h-8 px-3 rounded-lg text-xs font-medium bg-[#006EFF] hover:bg-[#005AD4] text-white transition-colors duration-150 cursor-pointer focus-ring whitespace-nowrap"
              >
                {t('footer.labels.invite')}
              </button>
            )}
          </div>
        )}
      </div>

      {removeParticipantData && (
        <RemoveParticipantAlertModal
          name={removeParticipantData.name}
          userId={removeParticipantData.userId}
          removeType={removeParticipantData.removeType}
          closeAlertModal={onCloseAlertModal}
        />
      )}

      {currentIsAdmin && showRandomPicker && (
        <RandomPickerModal
          excludeUserId={currentUserUserId}
          onResult={setHighlightedUserId}
          onClose={closeRandomPicker}
        />
      )}

      {canInvite && showInviteModal && <InviteParticipantModal onClose={closeInviteModal} />}
    </div>
  );
};

export default ParticipantsComponent;
