import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import Modal from '../../helpers/ui/modal';
import UserAvatar from '../../helpers/ui/userAvatar';
import { SearchIconSVG } from '../../assets/Icons/SearchIconSVG';
import { PopupCloseSVGIcon } from '../../assets/Icons/PopupCloseSVGIcon';
import { isDefaultEnglishRoomTitle } from '../../helpers/utils';
import { store, useAppDispatch, useAppSelector } from '../../store';
import { mergeResolvedAvatars, participantsSelector } from '../../store/slices/participantSlice';
import { addUserNotification } from '../../store/slices/roomSettingsSlice';
import {
  buildInRoomIdSet,
  canInviteParticipants,
  copyTextToClipboard,
  fetchInviteOrgTree,
  fetchMeetingShareInfo,
  getInviteParticipantsConfig,
  IInviteCandidate,
  IInviteContext,
  IInviteDepartment,
  IInviteOrgResult,
  IMeetingShareInfo,
  submitInviteParticipants,
} from './inviteService';

const PRIMARY_BUTTON_CLASSES =
  'primary-button h-10 px-5 flex items-center justify-center whitespace-nowrap text-sm font-semibold bg-Blue hover:bg-white border border-Blue2-600 rounded-[15px] text-white hover:text-Gray-950 transition-all duration-300 shadow-button-shadow cursor-pointer focus-ring disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:bg-Blue disabled:hover:text-white';

const SECONDARY_BUTTON_CLASSES =
  'secondary-button h-10 px-5 flex items-center justify-center whitespace-nowrap cursor-pointer text-sm font-semibold bg-white hover:bg-Blue dark:hover:bg-Blue border border-Blue2-600 rounded-[15px] text-Gray-950 hover:text-white transition-all duration-300 shadow-button-shadow dark:bg-dark-secondary dark:text-white dark:shadow-none focus-ring disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:bg-white disabled:hover:text-Gray-950 dark:disabled:hover:bg-dark-secondary dark:disabled:hover:text-white';

interface IDeptBreadcrumbItem {
  dept_id: string;
  name: string;
}

const DeptNodeIcon = ({ isOrg }: { isOrg: boolean }) =>
  isOrg ? (
    <svg
      aria-hidden="true"
      viewBox="0 0 20 20"
      fill="none"
      className="w-4 h-4"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M3.5 17.5h13" />
      <path d="M5 17.5V4.5A1.5 1.5 0 0 1 6.5 3h7A1.5 1.5 0 0 1 15 4.5v13" />
      <path d="M8 6.5h1M11 6.5h1M8 9.5h1M11 9.5h1M8 12.5h1M11 12.5h1M9 17.5V15h2v2.5" />
    </svg>
  ) : (
    <svg
      aria-hidden="true"
      viewBox="0 0 20 20"
      fill="none"
      className="w-4 h-4"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M2.75 6.25A1.75 1.75 0 0 1 4.5 4.5h3.15a1.5 1.5 0 0 1 1.17.56l.86 1.08a1.5 1.5 0 0 0 1.17.56h4.65a1.75 1.75 0 0 1 1.75 1.75v5.8A1.75 1.75 0 0 1 15.5 16h-11a1.75 1.75 0 0 1-1.75-1.75v-8Z" />
    </svg>
  );

const ChevronRightIcon = () => (
  <svg
    aria-hidden="true"
    viewBox="0 0 20 20"
    fill="none"
    className="w-4 h-4 shrink-0 text-Gray-400 dark:text-gray-500 group-hover:text-Gray-700 dark:group-hover:text-gray-300 transition-colors"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d="m7.5 4.5 5.5 5.5-5.5 5.5" />
  </svg>
);

interface IInviteParticipantModalProps {
  onClose(): void;
}

const InviteParticipantModal = ({ onClose }: IInviteParticipantModalProps) => {
  const { t } = useTranslation();
  const dispatch = useAppDispatch();

  const [keyword, setKeyword] = useState('');
  const [deptPath, setDeptPath] = useState<IDeptBreadcrumbItem[]>([]);
  const [candidates, setCandidates] = useState<IInviteCandidate[]>([]);
  const [departments, setDepartments] = useState<IInviteDepartment[]>([]);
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
  const orgCacheRef = useRef<Map<string, IInviteOrgResult>>(new Map());
  const listScrollRef = useRef<HTMLDivElement | null>(null);
  const breadcrumbRef = useRef<HTMLElement | null>(null);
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
      const rawTitle = (shareInfo?.room_title || inviteContext.roomTitle || '').trim();
      const roomTitle = isDefaultEnglishRoomTitle(rawTitle)
        ? t('header.default-room-title', { defaultValue: '视频会议' })
        : rawTitle;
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

  const trimmedKeyword = keyword.trim();
  const isSearching = trimmedKeyword.length > 0;
  const currentDeptId = deptPath.length > 0 ? deptPath[deptPath.length - 1].dept_id : '';

  const loadOrgData = useCallback(
    async (queryKeyword: string, targetDeptId: string, bypassCache = false) => {
      const normalizedKeyword = queryKeyword.trim();
      const cacheKey = targetDeptId;

      if (!normalizedKeyword && !bypassCache) {
        const cached = orgCacheRef.current.get(cacheKey);
        if (cached) {
          searchAbortRef.current?.abort();
          setSearchError(undefined);
          setCandidates(cached.users);
          setDepartments(cached.departments);
          setIsLoading(false);
          return;
        }
      }

      searchAbortRef.current?.abort();
      const controller = new AbortController();
      searchAbortRef.current = controller;

      setIsLoading(true);
      setSearchError(undefined);
      try {
        const result = await fetchInviteOrgTree(
          normalizedKeyword ? { keyword: normalizedKeyword } : { deptId: targetDeptId },
          inviteContext,
          controller.signal,
          config,
        );
        if (!controller.signal.aborted) {
          if (!normalizedKeyword) {
            orgCacheRef.current.set(cacheKey, result);
          }
          const avatarBatch: Record<string, string> = {};
          for (const u of result.users) {
            if (u.avatar) {
              avatarBatch[u.user_id] = u.avatar;
            }
          }
          if (Object.keys(avatarBatch).length > 0) {
            dispatch(mergeResolvedAvatars(avatarBatch));
          }
          setCandidates(result.users);
          setDepartments(normalizedKeyword ? [] : result.departments);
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
        setDepartments([]);
      } finally {
        if (!controller.signal.aborted) {
          setIsLoading(false);
        }
      }
    },
    [inviteContext, config, t, dispatch],
  );

  useEffect(() => {
    if (!canInviteOrg) {
      return;
    }
    if (trimmedKeyword) {
      const timer = window.setTimeout(() => {
        void loadOrgData(trimmedKeyword, currentDeptId);
      }, 300);

      return () => {
        window.clearTimeout(timer);
        searchAbortRef.current?.abort();
      };
    }

    void loadOrgData('', currentDeptId);
    return () => {
      searchAbortRef.current?.abort();
    };
  }, [trimmedKeyword, currentDeptId, loadOrgData, canInviteOrg]);

  useEffect(() => {
    if (deptPath.length > 0 && breadcrumbRef.current) {
      breadcrumbRef.current.scrollLeft = breadcrumbRef.current.scrollWidth;
    }
  }, [deptPath.length]);

  const enterDepartment = useCallback((dept: IInviteDepartment) => {
    if (listScrollRef.current) {
      listScrollRef.current.scrollTop = 0;
    }
    setDeptPath((prev) => {
      const existingIdx = prev.findIndex((item) => item.dept_id === dept.dept_id);
      if (existingIdx >= 0) {
        return prev.slice(0, existingIdx + 1);
      }
      return [...prev, { dept_id: dept.dept_id, name: dept.name }];
    });
  }, []);

  const navigateToBreadcrumb = useCallback((index: number) => {
    if (listScrollRef.current) {
      listScrollRef.current.scrollTop = 0;
    }
    setDeptPath((prev) => (index < 0 ? [] : prev.slice(0, index + 1)));
  }, []);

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
      maxWidth="max-w-2xl"
      customClass="max-h-[88dvh] flex flex-col"
      customBodyClass="flex-1 min-h-0 overflow-y-auto scrollBar"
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
              <div className="flex flex-wrap items-center gap-1.5 max-h-20 overflow-y-auto scrollBar">
                {selectedList.map((user) => (
                  <span
                    key={user.user_id}
                    className="inline-flex items-center gap-1.5 ps-1 pe-2 py-0.5 rounded-full text-xs font-medium bg-Blue/10 text-Blue2-600 dark:bg-Blue/20 dark:text-blue-200"
                  >
                    <UserAvatar
                      src={user.avatar}
                      name={user.name}
                      seed={user.user_id}
                      className="w-5 h-5 rounded-full text-[10px]"
                    />
                    <span className="max-w-[160px] truncate">{user.name}</span>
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

            <div className="border border-Gray-200 dark:border-Gray-800 rounded-xl bg-white dark:bg-dark-secondary overflow-hidden">
              {!isSearching && (deptPath.length > 0 || departments.length > 0) && (
                <nav
                  ref={breadcrumbRef}
                  aria-label={t('left-panel.invite.org-root').toString()}
                  className="px-3 py-2 border-b border-Gray-100 dark:border-Gray-800 bg-Gray-50/80 dark:bg-dark-secondary2/60 overflow-x-auto scrollBar"
                >
                  <ol className="flex items-center gap-1.5 whitespace-nowrap text-xs list-none m-0 p-0">
                    <li className="list-none flex items-center">
                      {deptPath.length === 0 ? (
                        <span
                          aria-current="location"
                          className="font-semibold text-Gray-900 dark:text-white"
                        >
                          {t('left-panel.invite.org-root')}
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => navigateToBreadcrumb(-1)}
                          className="text-Blue2-600 dark:text-blue-400 hover:underline cursor-pointer focus-ring rounded"
                        >
                          {t('left-panel.invite.org-root')}
                        </button>
                      )}
                    </li>
                    {deptPath.map((crumb, idx) => {
                      const isLast = idx === deptPath.length - 1;
                      return (
                        <li key={crumb.dept_id} className="list-none flex items-center gap-1.5">
                          <span
                            aria-hidden="true"
                            className="text-Gray-400 dark:text-gray-500 select-none"
                          >
                            &gt;
                          </span>
                          {isLast ? (
                            <span
                              aria-current="location"
                              title={crumb.name}
                              className="font-semibold text-Gray-900 dark:text-white max-w-[260px] truncate"
                            >
                              {crumb.name}
                            </span>
                          ) : (
                            <button
                              type="button"
                              title={crumb.name}
                              onClick={() => navigateToBreadcrumb(idx)}
                              className="text-Blue2-600 dark:text-blue-400 hover:underline cursor-pointer focus-ring rounded max-w-[200px] truncate"
                            >
                              {crumb.name}
                            </button>
                          )}
                        </li>
                      );
                    })}
                  </ol>
                </nav>
              )}

              <div
                ref={listScrollRef}
                className="h-[40dvh] min-h-[240px] max-h-[420px] overflow-y-auto scrollBar"
              >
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
                        void loadOrgData(trimmedKeyword, currentDeptId, true);
                      }}
                    >
                      {t('left-panel.invite.retry')}
                    </button>
                  </div>
                ) : candidates.length === 0 && departments.length === 0 ? (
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
                              className="w-5 h-5 sm:w-4 sm:h-4 rounded border-Gray-300 accent-Blue cursor-pointer disabled:cursor-not-allowed shrink-0"
                              checked={checked}
                              disabled={alreadyInRoom || isSubmitting}
                              onChange={() => toggleCandidate(candidate)}
                            />
                            <UserAvatar
                              src={candidate.avatar}
                              name={candidate.name}
                              seed={candidate.user_id}
                              className="w-9 h-9 rounded-full text-xs"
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
                    {departments.map((dept) => (
                      <li key={`dept-${dept.dept_id}`} className="list-none">
                        <button
                          type="button"
                          onClick={() => enterDepartment(dept)}
                          className="group w-full text-left flex items-center gap-3 px-3 py-3 sm:py-2.5 transition-colors cursor-pointer hover:bg-Gray-50 dark:hover:bg-Gray-800/60 focus-ring"
                        >
                          <span className="w-7 h-7 rounded-lg bg-Blue/10 dark:bg-Blue/15 text-Blue2-600 dark:text-blue-300 flex items-center justify-center shrink-0">
                            <DeptNodeIcon isOrg={dept.type === 'org'} />
                          </span>
                          <div className="min-w-0 flex-1 flex items-center gap-2">
                            <span className="text-sm font-medium text-Gray-950 dark:text-white truncate">
                              {dept.name}
                            </span>
                            {typeof dept.user_num === 'number' && dept.user_num > 0 && (
                              <span className="shrink-0 text-xs text-Gray-500 dark:text-gray-400">
                                {t('left-panel.invite.dept-member-count', {
                                  count: dept.user_num,
                                })}
                              </span>
                            )}
                          </div>
                          <ChevronRightIcon />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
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
