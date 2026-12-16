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
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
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

    const missing: IAvatarLookupUser[] = [];
    for (const p of participants) {
      if (!p.userId || isSkippableUserId(p.userId)) {
        continue;
      }
      if (p.metadata?.profilePic?.trim()) {
        continue;
      }
      const exUserId = p.metadata?.exUserId?.trim() || undefined;
      if (resolvedAvatars[p.userId] || (exUserId && resolvedAvatars[exUserId])) {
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

    if (!missing.length) {
      return;
    }

    const timer = window.setTimeout(() => {
      if (!mountedRef.current) {
        return;
      }
      const batch = missing.filter((u) => !requestedRef.current.has(u.user_id));
      if (!batch.length) {
        return;
      }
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
        })
        .catch(() => {
          // Allow retry on next participant change if request failed transiently.
          for (const u of batch) {
            requestedRef.current.delete(u.user_id);
          }
        });
    }, 250);

    return () => {
      window.clearTimeout(timer);
    };
  }, [participants, resolvedAvatars, config, dispatch]);
}
