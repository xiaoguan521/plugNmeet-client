import { getConfigValue } from '../../helpers/utils';
import { IParticipant } from '../../store/slices/interfaces/participant';

export interface IInviteParticipantsConfig {
  enabled: boolean;
  adminOnly: boolean;
  searchUsersUrl: string;
  inviteUsersUrl: string;
  authHeaderName: string;
  authTokenPrefix: string;
  useMock: boolean;
}

export interface IInviteCandidate {
  user_id: string;
  name: string;
  department?: string;
  avatar?: string;
}

export interface IInviteContext {
  roomId: string;
  roomSid: string;
  roomTitle: string;
  token: string;
  inviter: {
    user_id: string;
    ex_user_id: string;
    name: string;
  };
}

export interface IInviteSubmitResult {
  status: boolean;
  msg?: string;
}

const DEFAULT_CONFIG: IInviteParticipantsConfig = {
  enabled: false,
  adminOnly: true,
  searchUsersUrl: '',
  inviteUsersUrl: '',
  authHeaderName: 'Authorization',
  authTokenPrefix: 'Bearer ',
  useMock: false,
};

export const MOCK_INVITE_CANDIDATES: IInviteCandidate[] = [
  { user_id: 'oa-emp-1001', name: '张三', department: '综合办公室' },
  { user_id: 'oa-emp-1002', name: '李四', department: '信息中心' },
  { user_id: 'oa-emp-1003', name: '王五', department: '财务处' },
  { user_id: 'oa-emp-1004', name: '赵六', department: '业务一部' },
  { user_id: 'oa-emp-1005', name: '陈七', department: '业务二部' },
];

export function getInviteParticipantsConfig(): IInviteParticipantsConfig {
  const raw = getConfigValue<Partial<IInviteParticipantsConfig> | undefined>(
    'inviteParticipants',
    undefined,
  );
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_CONFIG };
  }

  return {
    enabled: Boolean(raw.enabled),
    adminOnly: raw.adminOnly ?? DEFAULT_CONFIG.adminOnly,
    searchUsersUrl: typeof raw.searchUsersUrl === 'string' ? raw.searchUsersUrl.trim() : '',
    inviteUsersUrl: typeof raw.inviteUsersUrl === 'string' ? raw.inviteUsersUrl.trim() : '',
    authHeaderName:
      typeof raw.authHeaderName === 'string'
        ? raw.authHeaderName.trim()
        : DEFAULT_CONFIG.authHeaderName,
    authTokenPrefix:
      typeof raw.authTokenPrefix === 'string'
        ? raw.authTokenPrefix
        : DEFAULT_CONFIG.authTokenPrefix,
    useMock: Boolean(raw.useMock),
  };
}

export function canInviteParticipants(
  isAdmin: boolean,
  config: IInviteParticipantsConfig = getInviteParticipantsConfig(),
): boolean {
  if (!config.enabled) {
    return false;
  }
  return !config.adminOnly || isAdmin;
}

export function buildInRoomIdSet(
  participants: ReadonlyArray<Pick<IParticipant, 'userId' | 'metadata'>>,
): Set<string> {
  const ids = new Set<string>();
  for (const p of participants) {
    if (p.userId) {
      ids.add(p.userId);
    }
    const exUserId = p.metadata?.exUserId;
    if (exUserId) {
      ids.add(exUserId);
    }
  }
  return ids;
}

function buildAuthHeaders(
  config: IInviteParticipantsConfig,
  token: string,
): Record<string, string> {
  const headers: Record<string, string> = {};
  if (config.authHeaderName && token) {
    headers[config.authHeaderName] = `${config.authTokenPrefix}${token}`;
  }
  return headers;
}

function normalizeCandidates(payload: unknown): IInviteCandidate[] {
  if (!payload || typeof payload !== 'object') {
    return [];
  }
  const obj = payload as Record<string, unknown>;
  const rawList = Array.isArray(obj.users)
    ? obj.users
    : Array.isArray(obj.data)
      ? obj.data
      : Array.isArray(obj.list)
        ? obj.list
        : [];

  const result: IInviteCandidate[] = [];
  for (const item of rawList) {
    if (!item || typeof item !== 'object') {
      continue;
    }
    const rec = item as Record<string, unknown>;
    const userId = String(rec.user_id ?? rec.userId ?? '').trim();
    const name = String(rec.name ?? '').trim();
    if (!userId || !name) {
      continue;
    }
    result.push({
      user_id: userId,
      name,
      department: typeof rec.department === 'string' ? rec.department : undefined,
      avatar: typeof rec.avatar === 'string' ? rec.avatar : undefined,
    });
  }
  return result;
}

export async function searchInviteCandidates(
  keyword: string,
  context: IInviteContext,
  signal?: AbortSignal,
  config: IInviteParticipantsConfig = getInviteParticipantsConfig(),
): Promise<IInviteCandidate[]> {
  const trimmed = keyword.trim();

  if (config.useMock) {
    if (signal?.aborted) {
      throw new DOMException('Aborted', 'AbortError');
    }
    if (!trimmed) {
      return [...MOCK_INVITE_CANDIDATES];
    }
    const q = trimmed.toLowerCase();
    return MOCK_INVITE_CANDIDATES.filter(
      (u) =>
        u.name.toLowerCase().includes(q) ||
        u.user_id.toLowerCase().includes(q) ||
        (u.department?.toLowerCase().includes(q) ?? false),
    );
  }

  if (!config.searchUsersUrl) {
    throw new Error('searchUsersUrl is not configured');
  }

  const base =
    typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : 'http://localhost';
  const url = new URL(config.searchUsersUrl, base);
  if (trimmed) {
    url.searchParams.set('keyword', trimmed);
  }
  if (context.roomId) {
    url.searchParams.set('room_id', context.roomId);
  }
  if (context.roomSid) {
    url.searchParams.set('room_sid', context.roomSid);
  }

  const res = await fetch(url.toString(), {
    method: 'GET',
    headers: {
      Accept: 'application/json',
      ...buildAuthHeaders(config, context.token),
    },
    signal,
  });

  if (!res.ok) {
    throw new Error(`HTTP ${res.status}`);
  }

  const data = (await res.json()) as Record<string, unknown>;
  if (data && data.status === false) {
    throw new Error(typeof data.msg === 'string' && data.msg ? data.msg : 'Failed to search users');
  }

  return normalizeCandidates(data);
}

export async function submitInviteParticipants(
  invitees: IInviteCandidate[],
  context: IInviteContext,
  config: IInviteParticipantsConfig = getInviteParticipantsConfig(),
): Promise<IInviteSubmitResult> {
  if (!invitees.length) {
    return { status: false, msg: 'No invitees selected' };
  }

  if (config.useMock) {
    return { status: true };
  }

  if (!config.inviteUsersUrl) {
    throw new Error('inviteUsersUrl is not configured');
  }

  const res = await fetch(config.inviteUsersUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      ...buildAuthHeaders(config, context.token),
    },
    body: JSON.stringify({
      room_id: context.roomId,
      room_sid: context.roomSid,
      room_title: context.roomTitle,
      inviter: context.inviter,
      invitees: invitees.map(({ user_id, name, department }) => ({
        user_id,
        name,
        ...(department ? { department } : {}),
      })),
    }),
  });

  if (!res.ok) {
    throw new Error(`HTTP ${res.status}`);
  }

  const data = (await res.json()) as Record<string, unknown>;
  if (data && data.status === false) {
    return {
      status: false,
      msg: typeof data.msg === 'string' ? data.msg : undefined,
    };
  }

  return {
    status: true,
    msg: typeof data?.msg === 'string' ? data.msg : undefined,
  };
}
