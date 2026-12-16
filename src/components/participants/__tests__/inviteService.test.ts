import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../../helpers/utils', () => ({
  getConfigValue: <T>(key: string, defaultValue?: T): T => {
    const win = (globalThis as { window?: { plugNmeetConfig?: Record<string, unknown> } }).window;
    const val = win?.plugNmeetConfig?.[key];
    return (val !== undefined && val !== null ? val : defaultValue) as T;
  },
}));

import {
  buildInRoomIdSet,
  canInviteParticipants,
  fetchInviteOrgTree,
  fetchParticipantAvatars,
  getInviteParticipantsConfig,
  IInviteContext,
  IInviteParticipantsConfig,
  MOCK_INVITE_CANDIDATES,
  notifyHostVoluntaryLeave,
  searchInviteCandidates,
  submitInviteParticipants,
} from '../inviteService';

const baseContext: IInviteContext = {
  roomId: 'oa-mtg-001',
  roomSid: 'sid-001',
  roomTitle: '周例会',
  token: 'pnm-jwt-token',
  inviter: {
    user_id: 'u-1001',
    ex_user_id: 'oa-emp-1001',
    name: '张三',
  },
};

afterEach(() => {
  vi.restoreAllMocks();
  delete (globalThis as { window?: unknown }).window;
});

describe('getInviteParticipantsConfig & canInviteParticipants', () => {
  it('defaults to disabled and adminOnly when config is missing', () => {
    const cfg = getInviteParticipantsConfig();
    expect(cfg.enabled).toBe(false);
    expect(cfg.adminOnly).toBe(true);
    expect(canInviteParticipants(true, cfg)).toBe(false);
  });

  it('respects adminOnly flag when enabled', () => {
    const adminOnlyCfg: IInviteParticipantsConfig = {
      enabled: true,
      adminOnly: true,
      searchUsersUrl: '',
      inviteUsersUrl: '',
      authHeaderName: 'Authorization',
      authTokenPrefix: 'Bearer ',
      useMock: true,
    };
    expect(canInviteParticipants(true, adminOnlyCfg)).toBe(true);
    expect(canInviteParticipants(false, adminOnlyCfg)).toBe(false);

    const openCfg = { ...adminOnlyCfg, adminOnly: false };
    expect(canInviteParticipants(false, openCfg)).toBe(true);
  });

  it('reads window.plugNmeetConfig.inviteParticipants', () => {
    (globalThis as { window?: unknown }).window = {
      plugNmeetConfig: {
        inviteParticipants: {
          enabled: true,
          adminOnly: false,
          searchUsersUrl: ' https://oa.example.com/users ',
          inviteUsersUrl: ' https://oa.example.com/invite ',
          authHeaderName: 'X-Auth',
          authTokenPrefix: '',
          useMock: true,
        },
      },
    };

    const cfg = getInviteParticipantsConfig();
    expect(cfg).toEqual({
      enabled: true,
      adminOnly: false,
      searchUsersUrl: 'https://oa.example.com/users',
      inviteUsersUrl: 'https://oa.example.com/invite',
      shareInfoUrl: '/ext/client/meeting/share-info',
      avatarsUrl: '/ext/client/org/avatars',
      hostLeftUrl: '/ext/client/meeting/host-left',
      authHeaderName: 'X-Auth',
      authTokenPrefix: '',
      useMock: true,
    });
  });
});

describe('buildInRoomIdSet', () => {
  it('collects both userId and metadata.exUserId', () => {
    const set = buildInRoomIdSet([
      { userId: 'u-1', metadata: { exUserId: 'oa-1' } as any },
      { userId: 'u-2', metadata: {} as any },
    ]);
    expect(set.has('u-1')).toBe(true);
    expect(set.has('oa-1')).toBe(true);
    expect(set.has('u-2')).toBe(true);
    expect(set.has('oa-2')).toBe(false);
  });
});

describe('searchInviteCandidates', () => {
  it('filters mock candidates by name, id or department', async () => {
    const cfg: IInviteParticipantsConfig = {
      enabled: true,
      adminOnly: true,
      searchUsersUrl: '',
      inviteUsersUrl: '',
      authHeaderName: 'Authorization',
      authTokenPrefix: 'Bearer ',
      useMock: true,
    };

    const all = await searchInviteCandidates('', baseContext, undefined, cfg);
    expect(all).toHaveLength(MOCK_INVITE_CANDIDATES.length);

    const byDept = await searchInviteCandidates('信息中心', baseContext, undefined, cfg);
    expect(byDept).toEqual([expect.objectContaining({ user_id: 'oa-emp-1002', name: '李四' })]);
  });

  it('throws when searchUsersUrl is missing in non-mock mode', async () => {
    const cfg: IInviteParticipantsConfig = {
      enabled: true,
      adminOnly: true,
      searchUsersUrl: '',
      inviteUsersUrl: '',
      authHeaderName: 'Authorization',
      authTokenPrefix: 'Bearer ',
      useMock: false,
    };
    await expect(searchInviteCandidates('张', baseContext, undefined, cfg)).rejects.toThrow(
      'searchUsersUrl is not configured',
    );
  });

  it('sends query params and Authorization header to OA search endpoint', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({
          status: true,
          users: [{ user_id: 'oa-2001', name: '孙八', department: '法务部' }],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    const cfg: IInviteParticipantsConfig = {
      enabled: true,
      adminOnly: true,
      searchUsersUrl: 'https://oa.example.com/api/users/search',
      inviteUsersUrl: '',
      authHeaderName: 'Authorization',
      authTokenPrefix: 'Bearer ',
      useMock: false,
    };

    const list = await searchInviteCandidates('孙', baseContext, undefined, cfg);
    expect(list).toEqual([
      { user_id: 'oa-2001', name: '孙八', department: '法务部', avatar: undefined },
    ]);

    expect(fetchSpy).toHaveBeenCalledTimes(1);
    const [reqUrl, reqInit] = fetchSpy.mock.calls[0];
    const parsed = new URL(String(reqUrl));
    expect(parsed.origin + parsed.pathname).toBe('https://oa.example.com/api/users/search');
    expect(parsed.searchParams.get('keyword')).toBe('孙');
    expect(parsed.searchParams.get('dept_id')).toBeNull();
    expect(parsed.searchParams.get('room_id')).toBe('oa-mtg-001');
    expect(parsed.searchParams.get('room_sid')).toBe('sid-001');
    expect((reqInit?.headers as Record<string, string> | undefined)?.Authorization).toBe(
      'Bearer pnm-jwt-token',
    );
  });
});

describe('fetchInviteOrgTree', () => {
  it('returns both users and departments and forwards dept_id on drill-down', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({
          status: true,
          users: [{ user_id: '200035624', name: '郭永强', department: '执行委员会' }],
          departments: [
            { dept_id: '130110000609', name: '贵州数字', type: 'org', user_num: 232 },
            { dept_id: '13011000060901', name: '营销项目部', type: 'dept', user_num: 3 },
            { dept_id: '13011000060901', name: '重复部门应去重', type: 'dept', user_num: 3 },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    const cfg: IInviteParticipantsConfig = {
      enabled: true,
      adminOnly: false,
      searchUsersUrl: 'https://oa.example.com/ext/client/org/tree',
      inviteUsersUrl: '',
      authHeaderName: 'Authorization',
      authTokenPrefix: 'Bearer ',
      useMock: false,
    };

    const res = await fetchInviteOrgTree({ deptId: '130110000609' }, baseContext, undefined, cfg);
    expect(res.users).toEqual([
      { user_id: '200035624', name: '郭永强', department: '执行委员会', avatar: undefined },
    ]);
    expect(res.departments).toEqual([
      {
        dept_id: '130110000609',
        name: '贵州数字',
        parent_id: undefined,
        type: 'org',
        user_num: 232,
      },
      {
        dept_id: '13011000060901',
        name: '营销项目部',
        parent_id: undefined,
        type: 'dept',
        user_num: 3,
      },
    ]);

    const [reqUrl] = fetchSpy.mock.calls[0];
    const parsed = new URL(String(reqUrl));
    expect(parsed.searchParams.get('dept_id')).toBe('130110000609');
    expect(parsed.searchParams.get('keyword')).toBeNull();
  });

  it('supports mock tree browsing and keyword search', async () => {
    const cfg: IInviteParticipantsConfig = {
      enabled: true,
      adminOnly: false,
      searchUsersUrl: '',
      inviteUsersUrl: '',
      authHeaderName: 'Authorization',
      authTokenPrefix: 'Bearer ',
      useMock: true,
    };

    const root = await fetchInviteOrgTree({}, baseContext, undefined, cfg);
    expect(root.users.length).toBeGreaterThan(0);
    expect(root.departments.length).toBeGreaterThan(0);

    const sub = await fetchInviteOrgTree(
      { deptId: root.departments[0].dept_id },
      baseContext,
      undefined,
      cfg,
    );
    expect(sub.users.length).toBeGreaterThan(0);

    const searched = await fetchInviteOrgTree({ keyword: '陈七' }, baseContext, undefined, cfg);
    expect(searched.users).toEqual([expect.objectContaining({ name: '陈七' })]);
    expect(searched.departments).toEqual([]);
  });
});

describe('submitInviteParticipants', () => {
  it('posts standard payload to OA invite endpoint', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ status: true, msg: '已通知' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    const cfg: IInviteParticipantsConfig = {
      enabled: true,
      adminOnly: true,
      searchUsersUrl: '',
      inviteUsersUrl: 'https://oa.example.com/api/meetings/invite',
      authHeaderName: 'Authorization',
      authTokenPrefix: 'Bearer ',
      useMock: false,
    };

    const res = await submitInviteParticipants(
      [{ user_id: 'oa-emp-1002', name: '李四', department: '信息中心' }],
      baseContext,
      cfg,
    );

    expect(res).toEqual({ status: true, msg: '已通知' });
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    const [reqUrl, reqInit] = fetchSpy.mock.calls[0];
    expect(reqUrl).toBe('https://oa.example.com/api/meetings/invite');
    expect(reqInit?.method).toBe('POST');
    expect((reqInit?.headers as Record<string, string> | undefined)?.Authorization).toBe(
      'Bearer pnm-jwt-token',
    );
    expect(JSON.parse(String(reqInit?.body))).toEqual({
      room_id: 'oa-mtg-001',
      room_sid: 'sid-001',
      room_title: '周例会',
      inviter: baseContext.inviter,
      invitees: [{ user_id: 'oa-emp-1002', name: '李四', department: '信息中心' }],
    });
  });

  it('returns status false when OA responds with business error', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ status: false, msg: '无权限邀请' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    const cfg: IInviteParticipantsConfig = {
      enabled: true,
      adminOnly: true,
      searchUsersUrl: '',
      inviteUsersUrl: 'https://oa.example.com/api/meetings/invite',
      authHeaderName: 'Authorization',
      authTokenPrefix: 'Bearer ',
      useMock: false,
    };

    const res = await submitInviteParticipants(
      [{ user_id: 'oa-emp-1002', name: '李四' }],
      baseContext,
      cfg,
    );
    expect(res).toEqual({ status: false, msg: '无权限邀请' });
  });

  it('forwards invitee avatar and normalizes headphoto field', async () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            status: true,
            users: [
              {
                user_id: '3354',
                name: '刘启宏',
                headphoto: ' https://img.example.com/3354.jpg ',
              },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ status: true }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      );

    const cfg: IInviteParticipantsConfig = {
      enabled: true,
      adminOnly: false,
      searchUsersUrl: 'https://oa.example.com/ext/client/org/tree',
      inviteUsersUrl: 'https://oa.example.com/ext/client/meeting/invite',
      authHeaderName: 'Authorization',
      authTokenPrefix: 'Bearer ',
      useMock: false,
    };

    const tree = await fetchInviteOrgTree({ keyword: '刘启宏' }, baseContext, undefined, cfg);
    expect(tree.users[0]?.avatar).toBe('https://img.example.com/3354.jpg');

    await submitInviteParticipants(tree.users, baseContext, cfg);
    const [, inviteInit] = fetchSpy.mock.calls[1];
    expect(JSON.parse(String(inviteInit?.body)).invitees).toEqual([
      { user_id: '3354', name: '刘启宏', avatar: 'https://img.example.com/3354.jpg' },
    ]);
  });
});

describe('fetchParticipantAvatars', () => {
  it('posts lookup batch to avatars endpoint and returns trimmed map', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({
          status: true,
          avatars: {
            '4616': ' https://img.example.com/4616.jpg ',
            '5000': '   ',
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    const cfg: IInviteParticipantsConfig = {
      enabled: true,
      adminOnly: false,
      searchUsersUrl: '/ext/client/org/tree',
      inviteUsersUrl: '/ext/client/meeting/invite',
      avatarsUrl: '/ext/client/org/avatars',
      authHeaderName: 'Authorization',
      authTokenPrefix: 'Bearer ',
      useMock: false,
    };

    const map = await fetchParticipantAvatars(
      [{ user_id: '4616', name: '刘晓晨' }],
      'pnm-jwt-token',
      undefined,
      cfg,
    );
    expect(map).toEqual({ '4616': 'https://img.example.com/4616.jpg' });
    const [reqUrl, reqInit] = fetchSpy.mock.calls[0];
    expect(reqUrl).toBe('/ext/client/org/avatars');
    expect(reqInit?.method).toBe('POST');
    expect((reqInit?.headers as Record<string, string> | undefined)?.Authorization).toBe(
      'Bearer pnm-jwt-token',
    );
  });

  it('derives avatarsUrl from searchUsersUrl when omitted and throws on HTTP error', async () => {
    (globalThis as { window?: unknown }).window = {
      plugNmeetConfig: {
        inviteParticipants: {
          enabled: true,
          searchUsersUrl: '/custom-prefix/org/tree',
        },
      },
    };
    const derived = getInviteParticipantsConfig();
    expect(derived.avatarsUrl).toBe('/custom-prefix/org/avatars');

    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('Bad Gateway', { status: 502 }));
    await expect(
      fetchParticipantAvatars([{ user_id: '4616', name: '刘晓晨' }], 'tok', undefined, derived),
    ).rejects.toThrow('HTTP 502');
  });
});

describe('notifyHostVoluntaryLeave', () => {
  it('posts to /ext/client/meeting/host-left with Bearer token and swallows errors', async () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(new Response(JSON.stringify({ status: true }), { status: 200 }))
      .mockRejectedValueOnce(new Error('network offline'));

    const cfg: IInviteParticipantsConfig = {
      enabled: true,
      adminOnly: false,
      searchUsersUrl: '/ext/client/org/tree',
      inviteUsersUrl: '/ext/client/meeting/invite',
      hostLeftUrl: '/ext/client/meeting/host-left',
      authHeaderName: 'Authorization',
      authTokenPrefix: 'Bearer ',
      useMock: false,
    };

    await notifyHostVoluntaryLeave('host-jwt-tok', cfg);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    const [reqUrl, reqInit] = fetchSpy.mock.calls[0];
    expect(reqUrl).toBe('/ext/client/meeting/host-left');
    expect(reqInit?.method).toBe('POST');
    expect(reqInit?.keepalive).toBe(true);
    expect((reqInit?.headers as Record<string, string> | undefined)?.Authorization).toBe(
      'Bearer host-jwt-tok',
    );

    // Network error must be swallowed without throwing
    await expect(notifyHostVoluntaryLeave('host-jwt-tok', cfg)).resolves.toBeUndefined();
  });
});
