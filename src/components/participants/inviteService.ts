import { getConfigValue } from '../../helpers/utils';
import { IParticipant } from '../../store/slices/interfaces/participant';

export interface IInviteParticipantsConfig {
  enabled: boolean;
  adminOnly: boolean;
  searchUsersUrl: string;
  inviteUsersUrl: string;
  shareInfoUrl?: string;
  avatarsUrl?: string;
  hostLeftUrl?: string;
  authHeaderName: string;
  authTokenPrefix: string;
  useMock: boolean;
}

export interface IAvatarLookupUser {
  user_id: string;
  ex_user_id?: string;
  name: string;
}

export interface IMeetingShareInfo {
  room_id: string;
  room_title: string;
  share_code: string;
  share_path: string;
  share_url: string;
}

export interface IInviteCandidate {
  user_id: string;
  name: string;
  department?: string;
  avatar?: string;
}

export interface IInviteDepartment {
  dept_id: string;
  name: string;
  parent_id?: string;
  type?: string;
  user_num?: number;
}

export interface IInviteOrgResult {
  users: IInviteCandidate[];
  departments: IInviteDepartment[];
}

export interface IInviteOrgQuery {
  keyword?: string;
  deptId?: string;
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
  shareInfoUrl: '/ext/client/meeting/share-info',
  avatarsUrl: '/ext/client/org/avatars',
  hostLeftUrl: '/ext/client/meeting/host-left',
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

const MOCK_ORG_TREE: Record<string, IInviteOrgResult> = {
  '': {
    users: MOCK_INVITE_CANDIDATES.slice(0, 2),
    departments: [
      { dept_id: 'mock-dept-1', name: '研发中心', type: 'dept', user_num: 3 },
      { dept_id: 'mock-org-1', name: '分公司', type: 'org', user_num: 2 },
    ],
  },
  'mock-dept-1': {
    users: MOCK_INVITE_CANDIDATES.slice(2, 4),
    departments: [{ dept_id: 'mock-dept-1-1', name: '前端项目组', type: 'dept', user_num: 1 }],
  },
  'mock-dept-1-1': {
    users: MOCK_INVITE_CANDIDATES.slice(4, 5),
    departments: [],
  },
  'mock-org-1': {
    users: MOCK_INVITE_CANDIDATES.slice(3, 5),
    departments: [],
  },
};

export function getInviteParticipantsConfig(): IInviteParticipantsConfig {
  const raw = getConfigValue<Partial<IInviteParticipantsConfig> | undefined>(
    'inviteParticipants',
    undefined,
  );
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_CONFIG };
  }

  const searchUsersUrl = typeof raw.searchUsersUrl === 'string' ? raw.searchUsersUrl.trim() : '';
  const explicitAvatarsUrl =
    typeof raw.avatarsUrl === 'string' && raw.avatarsUrl.trim() ? raw.avatarsUrl.trim() : '';
  const derivedAvatarsUrl =
    !explicitAvatarsUrl && /\/tree(?:\?.*)?$/.test(searchUsersUrl)
      ? searchUsersUrl.replace(/\/tree(?:\?.*)?$/, '/avatars')
      : '';

  return {
    enabled: Boolean(raw.enabled),
    adminOnly: raw.adminOnly ?? DEFAULT_CONFIG.adminOnly,
    searchUsersUrl,
    inviteUsersUrl: typeof raw.inviteUsersUrl === 'string' ? raw.inviteUsersUrl.trim() : '',
    shareInfoUrl:
      typeof raw.shareInfoUrl === 'string' && raw.shareInfoUrl.trim()
        ? raw.shareInfoUrl.trim()
        : DEFAULT_CONFIG.shareInfoUrl,
    avatarsUrl: explicitAvatarsUrl || derivedAvatarsUrl || DEFAULT_CONFIG.avatarsUrl,
    hostLeftUrl:
      typeof raw.hostLeftUrl === 'string' && raw.hostLeftUrl.trim()
        ? raw.hostLeftUrl.trim()
        : DEFAULT_CONFIG.hostLeftUrl,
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
  const dataObj =
    obj.data && typeof obj.data === 'object' && !Array.isArray(obj.data)
      ? (obj.data as Record<string, unknown>)
      : undefined;
  const rawList = Array.isArray(obj.users)
    ? obj.users
    : Array.isArray(dataObj?.users)
      ? dataObj.users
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
    const rawAvatar = rec.avatar ?? rec.headphoto ?? rec.profile_pic ?? rec.profilePic;
    const avatar = typeof rawAvatar === 'string' && rawAvatar.trim() ? rawAvatar.trim() : undefined;
    result.push({
      user_id: userId,
      name,
      department: typeof rec.department === 'string' ? rec.department : undefined,
      avatar,
    });
  }
  return result;
}

function normalizeDepartments(payload: unknown): IInviteDepartment[] {
  if (!payload || typeof payload !== 'object') {
    return [];
  }
  const obj = payload as Record<string, unknown>;
  const dataObj =
    obj.data && typeof obj.data === 'object' && !Array.isArray(obj.data)
      ? (obj.data as Record<string, unknown>)
      : undefined;
  const rawList = Array.isArray(obj.departments)
    ? obj.departments
    : Array.isArray(dataObj?.departments)
      ? dataObj.departments
      : [];

  const result: IInviteDepartment[] = [];
  const seen = new Set<string>();
  for (const item of rawList) {
    if (!item || typeof item !== 'object') {
      continue;
    }
    const rec = item as Record<string, unknown>;
    const deptId = String(rec.dept_id ?? rec.deptId ?? rec.id ?? '').trim();
    const name = String(rec.name ?? rec.dept_name ?? rec.deptName ?? '').trim();
    if (!deptId || !name || seen.has(deptId)) {
      continue;
    }
    seen.add(deptId);
    const parentRaw = rec.parent_id ?? rec.parentId;
    const rawUserNum = rec.user_num ?? rec.userNum ?? rec.usernum;
    const parsedUserNum =
      typeof rawUserNum === 'number'
        ? rawUserNum
        : typeof rawUserNum === 'string' && rawUserNum.trim() !== ''
          ? Number(rawUserNum)
          : undefined;
    result.push({
      dept_id: deptId,
      name,
      parent_id: typeof parentRaw === 'string' && parentRaw.trim() ? parentRaw.trim() : undefined,
      type: typeof rec.type === 'string' && rec.type.trim() ? rec.type.trim() : undefined,
      user_num:
        typeof parsedUserNum === 'number' && Number.isFinite(parsedUserNum) && parsedUserNum >= 0
          ? parsedUserNum
          : undefined,
    });
  }
  return result;
}

export async function fetchInviteOrgTree(
  query: IInviteOrgQuery,
  context: IInviteContext,
  signal?: AbortSignal,
  config: IInviteParticipantsConfig = getInviteParticipantsConfig(),
): Promise<IInviteOrgResult> {
  const trimmedKeyword = (query.keyword ?? '').trim();
  const trimmedDeptId = (query.deptId ?? '').trim();

  if (config.useMock) {
    if (signal?.aborted) {
      throw new DOMException('Aborted', 'AbortError');
    }
    if (trimmedKeyword) {
      const q = trimmedKeyword.toLowerCase();
      return {
        users: MOCK_INVITE_CANDIDATES.filter(
          (u) =>
            u.name.toLowerCase().includes(q) ||
            u.user_id.toLowerCase().includes(q) ||
            (u.department?.toLowerCase().includes(q) ?? false),
        ),
        departments: [],
      };
    }
    const node = MOCK_ORG_TREE[trimmedDeptId] ?? { users: [], departments: [] };
    return {
      users: [...node.users],
      departments: [...node.departments],
    };
  }

  if (!config.searchUsersUrl) {
    throw new Error('searchUsersUrl is not configured');
  }

  const base =
    typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : 'http://localhost';
  const url = new URL(config.searchUsersUrl, base);
  if (trimmedKeyword) {
    url.searchParams.set('keyword', trimmedKeyword);
  } else if (trimmedDeptId) {
    url.searchParams.set('dept_id', trimmedDeptId);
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

  return {
    users: normalizeCandidates(data),
    departments: normalizeDepartments(data),
  };
}

export async function searchInviteCandidates(
  keyword: string,
  context: IInviteContext,
  signal?: AbortSignal,
  config: IInviteParticipantsConfig = getInviteParticipantsConfig(),
): Promise<IInviteCandidate[]> {
  if (config.useMock && !keyword.trim()) {
    if (signal?.aborted) {
      throw new DOMException('Aborted', 'AbortError');
    }
    return [...MOCK_INVITE_CANDIDATES];
  }
  const result = await fetchInviteOrgTree({ keyword }, context, signal, config);
  return result.users;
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
      invitees: invitees.map(({ user_id, name, department, avatar }) => ({
        user_id,
        name,
        ...(department ? { department } : {}),
        ...(avatar ? { avatar } : {}),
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

export async function fetchParticipantAvatars(
  users: IAvatarLookupUser[],
  token: string,
  signal?: AbortSignal,
  config: IInviteParticipantsConfig = getInviteParticipantsConfig(),
): Promise<Record<string, string>> {
  if (!users.length || !token || config.useMock) {
    return {};
  }

  const endpoint = config.avatarsUrl || '/ext/client/org/avatars';

  const res = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      ...buildAuthHeaders(config, token),
    },
    body: JSON.stringify({ users }),
    signal,
  });

  if (!res.ok) {
    throw new Error(`HTTP ${res.status}`);
  }

  const payload = (await res.json()) as {
    status?: boolean;
    msg?: string;
    avatars?: Record<string, unknown>;
  };
  if (!payload?.status) {
    throw new Error(payload?.msg || 'Failed to fetch participant avatars');
  }
  if (!payload.avatars || typeof payload.avatars !== 'object') {
    return {};
  }

  const result: Record<string, string> = {};
  for (const [uid, val] of Object.entries(payload.avatars)) {
    if (typeof val === 'string' && val.trim()) {
      result[uid] = val.trim();
    }
  }
  return result;
}

export async function fetchMeetingShareInfo(
  context: IInviteContext,
  config: IInviteParticipantsConfig = getInviteParticipantsConfig(),
  signal?: AbortSignal,
): Promise<IMeetingShareInfo> {
  if (config.useMock) {
    const sharePath = `/assets/join.html?room_id=${encodeURIComponent(context.roomId)}&code=mock1234`;
    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    return {
      room_id: context.roomId,
      room_title: context.roomTitle || '视频会议',
      share_code: 'mock1234',
      share_path: sharePath,
      share_url: origin ? `${origin}${sharePath}` : sharePath,
    };
  }

  const endpoint = config.shareInfoUrl || '/ext/client/meeting/share-info';
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      ...buildAuthHeaders(config, context.token),
    },
    signal,
  });

  if (!res.ok) {
    throw new Error(`HTTP ${res.status}`);
  }

  const payload = (await res.json()) as {
    status?: boolean;
    msg?: string;
    data?: Partial<IMeetingShareInfo>;
  };
  if (!payload?.status || !payload.data?.share_code) {
    throw new Error(payload?.msg || 'Failed to fetch meeting share info');
  }

  const sharePath =
    payload.data.share_path ||
    `/assets/join.html?room_id=${encodeURIComponent(payload.data.room_id || context.roomId)}&code=${encodeURIComponent(payload.data.share_code)}`;
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  // Prefer current origin so intranet/internet users share links reachable from their network.
  const shareUrl = origin ? `${origin}${sharePath}` : payload.data.share_url || sharePath;

  return {
    room_id: payload.data.room_id || context.roomId,
    room_title: payload.data.room_title || context.roomTitle || '',
    share_code: payload.data.share_code,
    share_path: sharePath,
    share_url: shareUrl,
  };
}

/**
 * Best-effort notification to OA extension service that the host voluntarily
 * clicked "Leave meeting" (without ending the room for everyone), so the host
 * can immediately start a new meeting without being rejoined into the old one.
 * Bounded by an 800ms timeout and never throws or blocks session teardown.
 */
export async function notifyHostVoluntaryLeave(
  token: string,
  config: IInviteParticipantsConfig = getInviteParticipantsConfig(),
): Promise<void> {
  if (!token || config.useMock || typeof fetch !== 'function') {
    return;
  }

  const endpoint = config.hostLeftUrl || '/ext/client/meeting/host-left';
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : undefined;
  const timer =
    controller !== undefined
      ? setTimeout(() => {
          controller.abort();
        }, 800)
      : undefined;

  try {
    await fetch(endpoint, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        ...buildAuthHeaders(config, token),
      },
      keepalive: true,
      signal: controller?.signal,
    });
  } catch {
    // Ignore network / timeout errors so leaving a meeting is never blocked.
  } finally {
    if (timer !== undefined) {
      clearTimeout(timer);
    }
  }
}

export async function copyTextToClipboard(text: string): Promise<boolean> {
  if (!text) return false;
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fallback to execCommand below (e.g. non-secure context or restricted WebView).
    }
  }
  if (typeof document === 'undefined') {
    return false;
  }
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    textarea.style.pointerEvents = 'none';
    document.body.appendChild(textarea);
    textarea.select();
    textarea.setSelectionRange(0, text.length);
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}
