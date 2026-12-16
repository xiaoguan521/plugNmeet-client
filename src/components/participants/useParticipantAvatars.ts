import { useEffect, useMemo, useRef } from 'react';

import { store, useAppDispatch, useAppSelector } from '../../store';
import {
  mergeResolvedAvatars,
  participantsSelector,
  selectResolvedAvatars,
} from '../../store/slices/participantSlice';
import {
  fetchParticipantAvatars,
  getInviteParticipantsConfig,
  IAvatarLookupUser,
} from './inviteService';

const MAX_AVATAR_BATCH_SIZE = 100;
const MAX_RETRY_PER_USER = 2;

function isSkippableUserId(userId: string): boolean {
  const lower = userId.trim().toLowerCase();
  return (
    !lower ||
    lower.startsWith('guest-') ||
    lower.startsWith('guest_') ||
    lower.startsWith('recorder') ||
    lower.startsWith('pnm_')
  );
}

/**
 * Automatically backfills OA avatars for in-room participants whose join token
 * did not include profile_pic via the Redis-cached batch endpoint on oa-ext.
 */
export function useParticipantAvatars() {
  const dispatch = useAppDispatch();
  const participants = useAppSelector(participantsSelector.selectAll);
  const resolvedAvatars = useAppSelector(selectResolvedAvatars);
  const config = useMemo(() => getInviteParticipantsConfig(), []);
  const requestedRef = useRef<Set<string>>(new Set());
  const retryCountRef = useRef<Map<string, number>>(new Map());
  const retryTimerRef = useRef<number | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (retryTimerRef.current !== null) {
        window.clearTimeout(retryTimerRef.current);
        retryTimerRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (!config.enabled || config.useMock) {
      return;
    }
    const session = store.getState().session;
    const token = session.token;
    if (!token || session.currentUser?.isRecorder) {
      return;
    }

    const collectMissing = (): IAvatarLookupUser[] => {
      const state = store.getState();
      const latestParticipants = participantsSelector.selectAll(state);
      const latestResolved = selectResolvedAvatars(state);
      const missing: IAvatarLookupUser[] = [];
      for (const p of latestParticipants) {
        if (!p.userId || isSkippableUserId(p.userId)) {
          continue;
        }
        if (p.metadata?.profilePic?.trim()) {
          continue;
        }
        const exUserId = p.metadata?.exUserId?.trim() || undefined;
        if (latestResolved[p.userId] || (exUserId && latestResolved[exUserId])) {
          continue;
        }
        if (requestedRef.current.has(p.userId)) {
          continue;
        }
        const name = p.name?.trim() || '';
        if (!name) {
          continue;
        }
        missing.push({
          user_id: p.userId,
          ...(exUserId && exUserId !== p.userId ? { ex_user_id: exUserId } : {}),
          name,
        });
      }
      return missing;
    };

    const runBatch = () => {
      if (!mountedRef.current) {
        return;
      }
      const pending = collectMissing();
      if (!pending.length) {
        return;
      }
      const batch = pending.slice(0, MAX_AVATAR_BATCH_SIZE);
      const hasMore = pending.length > batch.length;
      for (const u of batch) {
        requestedRef.current.add(u.user_id);
      }

      fetchParticipantAvatars(batch, token, undefined, config)
        .then((avatars) => {
          if (!mountedRef.current) {
            return;
          }
          if (Object.keys(avatars).length > 0) {
            dispatch(mergeResolvedAvatars(avatars));
          }
          if (hasMore) {
            runBatch();
          }
        })
        .catch(() => {
          if (!mountedRef.current) {
            return;
          }
          let canRetryAny = false;
          for (const u of batch) {
            const tries = (retryCountRef.current.get(u.user_id) ?? 0) + 1;
            retryCountRef.current.set(u.user_id, tries);
            if (tries <= MAX_RETRY_PER_USER) {
              requestedRef.current.delete(u.user_id);
              canRetryAny = true;
            }
          }
          if (canRetryAny && retryTimerRef.current === null) {
            retryTimerRef.current = window.setTimeout(() => {
              retryTimerRef.current = null;
              runBatch();
            }, 2000);
          }
        });
    };

    // Quick pre-check using subscribed slices so effect stays idle when nothing is missing.
    let needsLookup = false;
    for (const p of participants) {
      if (
        p.userId &&
        !isSkippableUserId(p.userId) &&
        !p.metadata?.profilePic?.trim() &&
        !resolvedAvatars[p.userId] &&
        !(p.metadata?.exUserId && resolvedAvatars[p.metadata.exUserId]) &&
        !requestedRef.current.has(p.userId) &&
        p.name?.trim()
      ) {
        needsLookup = true;
        break;
      }
    }
    if (!needsLookup) {
      return;
    }

    const timer = window.setTimeout(runBatch, 250);
    return () => {
      window.clearTimeout(timer);
    };
  }, [participants, resolvedAvatars, config, dispatch]);
}
