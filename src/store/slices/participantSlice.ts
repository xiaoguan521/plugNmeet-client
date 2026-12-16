import { createEntityAdapter, createSelector, createSlice, PayloadAction } from '@reduxjs/toolkit';
import { isEqual } from 'es-toolkit';

import { RootState } from '..';
import { IParticipant, IVisibleParticipantInfo } from './interfaces/participant';

const participantAdapter = createEntityAdapter({
  selectId: (participant: IParticipant) => participant.userId,
  sortComparer: (a: IParticipant, b: IParticipant) => a.name.localeCompare(b.name),
});

const participantsSlice = createSlice({
  name: 'participants',
  initialState: participantAdapter.getInitialState({
    resolvedAvatars: {} as Record<string, string>,
  }),
  reducers: {
    addParticipant: participantAdapter.addOne,
    removeParticipant: participantAdapter.removeOne,
    updateParticipant: participantAdapter.updateOne,
    mergeResolvedAvatars: (state, action: PayloadAction<Record<string, string>>) => {
      for (const [uid, avatar] of Object.entries(action.payload)) {
        const cleanId = uid.trim();
        const cleanAvatar = typeof avatar === 'string' ? avatar.trim() : '';
        if (cleanId && cleanAvatar && state.resolvedAvatars[cleanId] !== cleanAvatar) {
          state.resolvedAvatars[cleanId] = cleanAvatar;
        }
      }
    },
  },
});

export const participantsSelector = participantAdapter.getSelectors(
  (state: RootState) => state.participants,
);

export const selectResolvedAvatars = (state: RootState) => state.participants.resolvedAvatars;

export const selectParticipantAvatar = (
  state: RootState,
  userId?: string,
  exUserId?: string,
  profilePic?: string,
): string | undefined => {
  if (profilePic && profilePic.trim()) {
    return profilePic.trim();
  }
  const map = state.participants.resolvedAvatars;
  if (userId && map[userId]) {
    return map[userId];
  }
  if (exUserId && map[exUserId]) {
    return map[exUserId];
  }
  return undefined;
};

export const { addParticipant, removeParticipant, updateParticipant, mergeResolvedAvatars } =
  participantsSlice.actions;
export default participantsSlice.reducer;

export const selectWaitingParticipants = createSelector(
  [participantsSelector.selectAll],
  (participants) => participants.filter((p) => p.metadata.waitForApproval),
  {
    memoizeOptions: {
      resultEqualityCheck: isEqual,
    },
  },
);

// our custom selectors
export const selectBasicParticipants = createSelector(
  [participantsSelector.selectAll],
  (participants) =>
    participants.map((p) => ({
      userId: p.userId,
      sid: p.sid,
      name: p.name,
      isAdmin: !!p.metadata?.isAdmin,
    })),
  {
    memoizeOptions: { resultEqualityCheck: isEqual },
  },
);

export const selectWhiteboardParticipants = createSelector(
  [participantsSelector.selectAll],
  (participants) =>
    participants.map((p) => ({
      userId: p.userId,
      sid: p.sid,
      name: p.name,
      isAdmin: !!p.metadata?.isAdmin,
      isPresent: !!p.metadata?.isPresenter,
      isWhiteboardLocked: !!p.metadata?.lockSettings?.lockWhiteboard,
    })),
  {
    memoizeOptions: { resultEqualityCheck: isEqual },
  },
);

const selectParticipantsForListDisplay = createSelector(
  [participantsSelector.selectAll, selectResolvedAvatars],
  (participants, resolvedAvatars) =>
    participants.map(
      (p) =>
        ({
          userId: p.userId,
          name: p.name,
          isAdmin: p.metadata.isAdmin,
          waitForApproval: p.metadata.waitForApproval,
          profilePic:
            p.metadata.profilePic ||
            resolvedAvatars[p.userId] ||
            (p.metadata.exUserId ? resolvedAvatars[p.metadata.exUserId] : undefined),
        }) as IVisibleParticipantInfo,
    ),
  {
    memoizeOptions: {
      resultEqualityCheck: isEqual,
    },
  },
);

export interface IRaisedHandsQueue {
  // userId -> 1-based position in the raise order
  positions: Record<string, number>;
  // total number of currently raised hands
  count: number;
}

export const selectRaisedHandsQueue = createSelector(
  [participantsSelector.selectAll],
  (participants): IRaisedHandsQueue => {
    const raisedAtMs = (p: IParticipant) => {
      const n = Number(p.metadata?.raisedHand?.raisedAt);
      return Number.isNaN(n) ? 0 : n;
    };

    const raised = participants
      .filter((p) => p.metadata?.raisedHand?.isRaised === true)
      .sort((a, b) => {
        const at = raisedAtMs(a);
        const bt = raisedAtMs(b);
        if (at !== bt) {
          return at - bt;
        }
        return a.userId.localeCompare(b.userId);
      });

    const positions: Record<string, number> = {};
    raised.forEach((p, i) => {
      positions[p.userId] = i + 1;
    });

    return { positions, count: raised.length };
  },
  {
    memoizeOptions: { resultEqualityCheck: isEqual },
  },
);

export const selectVisibleParticipants = createSelector(
  [
    selectParticipantsForListDisplay,
    selectRaisedHandsQueue,
    (state: RootState, isAdmin: boolean) => isAdmin,
    (state: RootState, isAdmin: boolean, search: string) => search,
    (state: RootState, isAdmin: boolean, search: string, allowViewOtherUsers: boolean) =>
      allowViewOtherUsers,
    (
      state: RootState,
      isAdmin: boolean,
      search: string,
      allowViewOtherUsers: boolean,
      currentUserId: string | undefined,
    ) => currentUserId,
  ],
  (participants, queue, isAdmin, search, allowViewOtherUsers, currentUserId) => {
    let list = participants.filter(
      (p) => p.name !== '' && p.userId !== 'RECORDER_BOT' && p.userId !== 'RTMP_BOT',
    );

    if (!isAdmin && !allowViewOtherUsers) {
      list = list.filter((p) => p.isAdmin || p.userId === currentUserId);
    }

    if (search) {
      list = list.filter((p) => p.name.toLocaleLowerCase().includes(search.toLocaleLowerCase()));
    }

    // Raised-hands-first ordering is an admin-only concern (managing the queue).
    // Non-admins keep the baseline name order. .sort() mutates the array, but
    // `list` is already a filtered copy, so this is safe.
    if (isAdmin) {
      // Raised hands float to the top in queue order (matches the 1/2/3 badges).
      // Returns 0 for non-raised pairs so the stable sort keeps the baseline name
      // order (entity adapter sortComparer).
      const raisedRank = (a: IVisibleParticipantInfo, b: IVisibleParticipantInfo) => {
        const pa = queue.positions[a.userId];
        const pb = queue.positions[b.userId];
        if (pa && pb) return pa - pb;
        if (pa) return -1;
        if (pb) return 1;
        return 0;
      };

      // waiting-room users stay on top, then raised hands, then the rest.
      return list.sort((a, b) => {
        if (a.waitForApproval !== b.waitForApproval) {
          return a.waitForApproval ? -1 : 1;
        }
        return raisedRank(a, b);
      });
    }
    return list;
  },
);
