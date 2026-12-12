import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import Modal from '../../helpers/ui/modal';
import { SearchIconSVG } from '../../assets/Icons/SearchIconSVG';
import { PopupCloseSVGIcon } from '../../assets/Icons/PopupCloseSVGIcon';
import { store, useAppDispatch, useAppSelector } from '../../store';
import { participantsSelector } from '../../store/slices/participantSlice';
import { addUserNotification } from '../../store/slices/roomSettingsSlice';
import {
  buildInRoomIdSet,
  canInviteParticipants,
  copyTextToClipboard,
  fetchMeetingShareInfo,
  getInviteParticipantsConfig,
  IInviteCandidate,
  IInviteContext,
  IMeetingShareInfo,
  searchInviteCandidates,
  submitInviteParticipants,
} from './inviteService';

const PRIMARY_BUTTON_CLASSES =
  'primary-button h-10 px-5 flex items-center justify-center whitespace-nowrap text-sm font-semibold bg-Blue hover:bg-white border border-Blue2-600 rounded-[15px] text-white hover:text-Gray-950 transition-all duration-300 shadow-button-shadow cursor-pointer focus-ring disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:bg-Blue disabled:hover:text-white';

const SECONDARY_BUTTON_CLASSES =
  'secondary-button h-10 px-5 flex items-center justify-center whitespace-nowrap cursor-pointer text-sm font-semibold bg-white hover:bg-Blue dark:hover:bg-Blue border border-Blue2-600 rounded-[15px] text-Gray-950 hover:text-white transition-all duration-300 shadow-button-shadow dark:bg-dark-secondary dark:text-white dark:shadow-none focus-ring disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:bg-white disabled:hover:text-Gray-950 dark:disabled:hover:bg-dark-secondary dark:disabled:hover:text-white';

interface IInviteParticipantModalProps {
  onClose(): void;
}

const InviteParticipantModal = ({ onClose }: IInviteParticipantModalProps) => {
  const { t } = useTranslation();
  const dispatch = useAppDispatch();

  const [keyword, setKeyword] = useState('');
  const [candidates, setCandidates] = useState<IInviteCandidate[]>([]);
  const [selectedMap, setSelectedMap] = useState<Record<string, IInviteCandidate>>({});
  const [isLoading, setIsLoading] = useState(false);
  const [searchError, setSearchError] = useState<string>();
  const [submitError, setSubmitError] = useState<string>();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [shareInfo, setShareInfo] = useState<IMeetingShareInfo | null>(null);
  const [shareLoading, setShareLoading] = useState(true);
  const [copiedKey, setCopiedKey] = useState<'id' | 'link' | 'all' | null>(null);

  const submittingRef = useRef(false);
  const searchAbortRef = useRef<AbortController | null>(null);
  const copyTimerRef = useRef<number | null>(null);
  const config = useMemo(() => getInviteParticipantsConfig(), []);
  const canInviteOrg = useMemo(() => {
    const isAdmin = !!store.getState().session.currentUser?.metadata?.isAdmin;
    return canInviteParticipants(isAdmin, config);
  }, [config]);
  const allParticipants = useAppSelector(participantsSelector.selectAll);
  const inRoomIds = useMemo(() => buildInRoomIdSet(allParticipants), [allParticipants]);

  const inviteContext = useMemo<IInviteContext>(() => {
    const session = store.getState().session;
    const currentUser = session.currentUser;
    return {
      roomId: session.currentRoom.roomId,
      roomSid: session.currentRoom.sid,
      roomTitle: session.currentRoom.metadata?.roomTitle ?? '',
      token: session.token,
      inviter: {
        user_id: currentUser?.userId ?? '',
        ex_user_id: currentUser?.metadata?.exUserId ?? currentUser?.userId ?? '',
        name: currentUser?.name ?? '',
      },
    };
  }, []);

  const selectedList = useMemo(
    () => Object.values(selectedMap).filter((u) => !inRoomIds.has(u.user_id)),
    [selectedMap, inRoomIds],
  );

  useEffect(() => {
    const controller = new AbortController();
    setShareLoading(true);

    fetchMeetingShareInfo(inviteContext, config, controller.signal)
      .then((info) => {
        if (!controller.signal.aborted) {
          setShareInfo(info);
        }
      })
      .catch(() => {
        // Fallback: keep room_id copyable even if guest link endpoint is unavailable.
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setShareLoading(false);
        }
      });

    return () => {
      controller.abort();
      if (copyTimerRef.current) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, [inviteContext, config]);

  const handleCopy = useCallback(
    async (kind: 'id' | 'link' | 'all') => {
      const roomId = shareInfo?.room_id || inviteContext.roomId;
      const roomTitle = shareInfo?.room_title || inviteContext.roomTitle || '视频会议';
      const shareUrl = shareInfo?.share_url || '';

      let text = '';
      if (kind === 'id') {
        text = roomId;
      } else if (kind === 'link') {
        text = shareUrl;
      } else {
        const lines = [
          t('left-panel.invite.share.inviter-line', {
            name: inviteContext.inviter.name || '参会人',
          }),
          t('left-panel.invite.share.title-line', { title: roomTitle }),
          t('left-panel.invite.share.room-id-line', { roomId }),
        ];
        if (shareUrl) {
          lines.push(t('left-panel.invite.share.link-line', { url: shareUrl }));
        }
        text = lines.join('\n');
      }

      const ok = await copyTextToClipboard(text);
      if (!ok) {
        dispatch(
          addUserNotification({
            message: t('left-panel.invite.share.copy-failed'),
            typeOption: 'warning',
          }),
        );
        return;
      }

      setCopiedKey(kind);
      if (copyTimerRef.current) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => setCopiedKey(null), 2000);

      const noticeKey =
        kind === 'id'
          ? 'left-panel.invite.share.copied-room-id'
          : kind === 'link'
            ? 'left-panel.invite.share.copied-link'
            : 'left-panel.invite.share.copied-all';
      dispatch(
        addUserNotification({
          message: t(noticeKey),
          typeOption: 'info',
        }),
      );
    },
    [shareInfo, inviteContext, dispatch, t],
  );

  const runSearch = useCallback(
    async (query: string) => {
      searchAbortRef.current?.abort();
      const controller = new AbortController();
      searchAbortRef.current = controller;

      setIsLoading(true);
      setSearchError(undefined);
      try {
        const list = await searchInviteCandidates(query, inviteContext, controller.signal, config);
        if (!controller.signal.aborted) {
          setCandidates(list);
        }
      } catch (err) {
        if (controller.signal.aborted) {
          return;
        }
        const message = err instanceof Error ? err.message : '';
        setSearchError(
          message === 'searchUsersUrl is not configured'
            ? t('left-panel.invite.not-configured')
            : message || t('left-panel.invite.search-failed'),
        );
        setCandidates([]);
      } finally {
        if (!controller.signal.aborted) {
          setIsLoading(false);
        }
      }
    },
    [inviteContext, config, t],
  );

  useEffect(() => {
    if (!canInviteOrg) {
      return;
    }
    const timer = window.setTimeout(() => {
      void runSearch(keyword);
    }, 300);

    return () => {
      window.clearTimeout(timer);
      searchAbortRef.current?.abort();
    };
  }, [keyword, runSearch, canInviteOrg]);

  const toggleCandidate = useCallback((candidate: IInviteCandidate) => {
    setSubmitError(undefined);
    setSelectedMap((prev) => {
      const next = { ...prev };
      if (next[candidate.user_id]) {
        delete next[candidate.user_id];
      } else {
        next[candidate.user_id] = candidate;
      }
      return next;
    });
  }, []);

  const removeSelected = useCallback((userId: string) => {
    setSelectedMap((prev) => {
      const next = { ...prev };
      delete next[userId];
      return next;
    });
  }, []);

  const handleSubmit = async () => {
    if (!selectedList.length || submittingRef.current) {
      return;
    }

    submittingRef.current = true;
    setIsSubmitting(true);
    setSubmitError(undefined);

    try {
      const res = await submitInviteParticipants(selectedList, inviteContext, config);
      if (!res.status) {
        setSubmitError(res.msg || t('left-panel.invite.submit-failed'));
        return;
      }
      dispatch(
        addUserNotification({
          message:
            res.msg ||
            t('left-panel.invite.submit-success', {
              count: selectedList.length,
            }),
          typeOption: 'info',
        }),
      );
      onClose();
    } catch (err) {
      const message = err instanceof Error ? err.message : '';
      setSubmitError(
        message === 'inviteUsersUrl is not configured'
          ? t('left-panel.invite.not-configured')
          : message || t('left-panel.invite.submit-failed'),
      );
    } finally {
      submittingRef.current = false;
      setIsSubmitting(false);
    }
  };

  return (
    <Modal
      show={true}
      onClose={onClose}
      closeOnEscape
      title={t('left-panel.invite.title')}
      maxWidth="max-w-lg"
      customClass="max-h-[90dvh] flex flex-col"
      customBodyClass="overflow-y-auto scrollBar"
      renderButtons={() => (
        <div className="flex items-center gap-2 w-full sm:w-auto">
          <button
            type="button"
            className={`${SECONDARY_BUTTON_CLASSES} flex-1 sm:flex-none`}
            disabled={isSubmitting}
            onClick={onClose}
          >
            {canInviteOrg ? t('cancel') : t('close')}
          </button>
          {canInviteOrg && (
            <button
              type="button"
              className={`${PRIMARY_BUTTON_CLASSES} flex-1 sm:flex-none`}
              disabled={isSubmitting || selectedList.length === 0}
              onClick={handleSubmit}
            >
              {isSubmitting
                ? t('left-panel.invite.sending')
                : t('left-panel.invite.send', { count: selectedList.length })}
            </button>
          )}
        </div>
      )}
    >
      <div className="flex flex-col gap-3">
        {/* Share meeting card: available to all participants */}
        <div className="rounded-xl border border-Gray-200 dark:border-white/10 bg-Gray-50 dark:bg-dark-secondary2 p-3 flex flex-col gap-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-Gray-700 dark:text-gray-300">
              {t('left-panel.invite.share.section-title')}
            </span>
            <button
              type="button"
              disabled={shareLoading}
              onClick={() => void handleCopy('all')}
              className="px-2.5 py-1 rounded-lg text-xs font-medium bg-[#006EFF] hover:bg-[#005AD4] disabled:opacity-50 disabled:cursor-not-allowed text-white transition-colors cursor-pointer focus-ring whitespace-nowrap"
            >
              {shareLoading
                ? t('left-panel.invite.share.loading-link')
                : copiedKey === 'all'
                  ? `${t('left-panel.invite.share.copied')} ✓`
                  : t('left-panel.invite.share.copy-all')}
            </button>
          </div>

          <div className="flex items-center justify-between gap-2 text-xs">
            <div className="min-w-0 flex items-center gap-2">
              <span className="shrink-0 text-Gray-600 dark:text-gray-400">
                {t('left-panel.invite.share.room-id-label')}
              </span>
              <span className="font-mono font-semibold text-Gray-950 dark:text-white truncate select-all">
                {shareInfo?.room_id || inviteContext.roomId}
              </span>
            </div>
            <button
              type="button"
              onClick={() => void handleCopy('id')}
              className="shrink-0 px-2 py-1 rounded-md text-xs font-medium border border-Gray-200 dark:border-white/15 bg-white dark:bg-dark-primary text-Gray-800 dark:text-gray-200 hover:bg-Gray-100 dark:hover:bg-white/10 transition-colors cursor-pointer focus-ring"
            >
              {copiedKey === 'id'
                ? `${t('left-panel.invite.share.copied')} ✓`
                : t('left-panel.invite.share.copy-room-id')}
            </button>
          </div>

          <div className="flex items-center justify-between gap-2 text-xs">
            <div className="min-w-0 flex items-center gap-2 flex-1">
              <span className="shrink-0 text-Gray-600 dark:text-gray-400">
                {t('left-panel.invite.share.link-label')}
              </span>
              {shareLoading ? (
                <span className="text-Gray-500 dark:text-gray-400 truncate">
                  {t('left-panel.invite.share.loading-link')}
                </span>
              ) : shareInfo?.share_url ? (
                <span
                  className="text-Gray-800 dark:text-gray-200 truncate select-all"
                  title={shareInfo.share_url}
                >
                  {shareInfo.share_url}
                </span>
              ) : (
                <span className="text-Gray-500 dark:text-gray-400 truncate">
                  {t('left-panel.invite.share.link-unavailable')}
                </span>
              )}
            </div>
            {shareInfo?.share_url && (
              <button
                type="button"
                onClick={() => void handleCopy('link')}
                className="shrink-0 px-2 py-1 rounded-md text-xs font-medium border border-Gray-200 dark:border-white/15 bg-white dark:bg-dark-primary text-Gray-800 dark:text-gray-200 hover:bg-Gray-100 dark:hover:bg-white/10 transition-colors cursor-pointer focus-ring"
              >
                {copiedKey === 'link'
                  ? `${t('left-panel.invite.share.copied')} ✓`
                  : t('left-panel.invite.share.copy-link')}
              </button>
            )}
          </div>
        </div>

        {canInviteOrg && (
          <>
            <div className="flex items-center justify-between pt-0.5">
              <span className="text-xs font-semibold text-Gray-700 dark:text-gray-300">
                {t('left-panel.invite.share.oa-section-title')}
              </span>
            </div>
            {config.useMock && (
              <p className="text-xs px-3 py-1.5 rounded-lg bg-amber-50 text-amber-800 border border-amber-200 dark:bg-amber-950/40 dark:text-amber-200 dark:border-amber-800">
                {t('left-panel.invite.mock-hint')}
              </p>
            )}

            <div className="relative">
              <div className="text-Gray-600 dark:text-white absolute top-1/2 -translate-y-1/2 start-3 pointer-events-none">
                <SearchIconSVG />
              </div>
              <input
                dir="auto"
                type="search"
                autoComplete="off"
                value={keyword}
                aria-label={t('left-panel.invite.search-placeholder').toString()}
                placeholder={t('left-panel.invite.search-placeholder').toString()}
                className="text-Gray-950 dark:text-white placeholder:text-Gray-600 dark:placeholder:text-Gray-400 h-10 sm:h-9 rounded-lg bg-white dark:bg-dark-secondary border border-Gray-200 dark:border-Gray-700 w-full ps-9 pe-3 outline-hidden focus-ring text-base sm:text-sm"
                onChange={(e) => setKeyword(e.target.value)}
              />
            </div>

            {selectedList.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                {selectedList.map((user) => (
                  <span
                    key={user.user_id}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium bg-Blue/10 text-Blue2-600 dark:bg-Blue/20 dark:text-blue-200"
                  >
                    <span className="max-w-[140px] truncate">{user.name}</span>
                    <button
                      type="button"
                      aria-label={t('left-panel.invite.remove-selected', {
                        name: user.name,
                      }).toString()}
                      className="inline-flex items-center justify-center w-5 h-5 sm:w-4 sm:h-4 rounded-full hover:bg-Blue/20 cursor-pointer focus-ring"
                      onClick={() => removeSelected(user.user_id)}
                    >
                      <PopupCloseSVGIcon classes="w-3 h-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}

            <div className="border border-Gray-200 dark:border-Gray-800 rounded-xl bg-white dark:bg-dark-secondary max-h-[34dvh] sm:max-h-56 overflow-y-auto scrollBar">
              {isLoading ? (
                <p
                  role="status"
                  className="py-8 text-center text-sm text-Gray-600 dark:text-Gray-400"
                >
                  {t('left-panel.invite.loading')}
                </p>
              ) : searchError ? (
                <div
                  role="alert"
                  className="py-6 px-4 text-center flex flex-col items-center gap-2"
                >
                  <p className="text-sm text-red-600 dark:text-red-400">{searchError}</p>
                  <button
                    type="button"
                    className="text-xs font-medium text-Blue2-600 dark:text-blue-300 underline cursor-pointer focus-ring"
                    onClick={() => {
                      void runSearch(keyword);
                    }}
                  >
                    {t('left-panel.invite.retry')}
                  </button>
                </div>
              ) : candidates.length === 0 ? (
                <p
                  role="status"
                  className="py-8 text-center text-sm text-Gray-600 dark:text-Gray-400"
                >
                  {t('left-panel.invite.empty')}
                </p>
              ) : (
                <ul className="divide-y divide-Gray-100 dark:divide-Gray-800 list-none m-0 p-0">
                  {candidates.map((candidate) => {
                    const alreadyInRoom = inRoomIds.has(candidate.user_id);
                    const checked = !alreadyInRoom && Boolean(selectedMap[candidate.user_id]);
                    return (
                      <li key={candidate.user_id} className="list-none">
                        <label
                          className={`flex items-center gap-3 px-3 py-3 sm:py-2.5 transition-colors ${
                            alreadyInRoom
                              ? 'opacity-60 cursor-not-allowed'
                              : 'cursor-pointer hover:bg-Gray-50 dark:hover:bg-Gray-800/60'
                          }`}
                        >
                          <input
                            type="checkbox"
                            className="w-5 h-5 sm:w-4 sm:h-4 rounded border-Gray-300 accent-Blue cursor-pointer disabled:cursor-not-allowed"
                            checked={checked}
                            disabled={alreadyInRoom || isSubmitting}
                            onChange={() => toggleCandidate(candidate)}
                          />
                          <div className="min-w-0 flex-1">
                            <p className="text-sm font-medium text-Gray-950 dark:text-white truncate">
                              {candidate.name}
                            </p>
                            <p className="text-xs text-Gray-600 dark:text-gray-400 truncate">
                              {candidate.department
                                ? `${candidate.department} · ${candidate.user_id}`
                                : candidate.user_id}
                            </p>
                          </div>
                          {alreadyInRoom && (
                            <span className="shrink-0 text-xs px-2 py-0.5 rounded-full bg-Gray-100 text-Gray-600 dark:bg-Gray-800 dark:text-gray-300">
                              {t('left-panel.invite.already-in-room')}
                            </span>
                          )}
                        </label>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>

            {submitError && (
              <p role="alert" className="text-sm text-red-600 dark:text-red-400">
                {submitError}
              </p>
            )}
          </>
        )}
      </div>
    </Modal>
  );
};

export default InviteParticipantModal;
