import { afterEach, expect, it, vi } from 'vitest';
import type { NatsSubjects } from 'plugnmeet-protocol-js';
import ConnectNats from '../ConnectNats';

const { teardown, enqueue } = vi.hoisted(() => ({ teardown: vi.fn(), enqueue: vi.fn() }));
vi.mock('../SubscriptionHandler', () => ({
  default: class {
    handleParticipants = { clearParticipantCounterInterval: vi.fn() };
  },
}));
vi.mock('../MessageQueue', () => ({
  default: class {
    addToQueue = enqueue;
    setIsConnected = vi.fn();
  },
}));
vi.mock('../../nativeBridge', () => ({
  isHybridMode: () => true,
  teardownNativePublisher: teardown,
}));
vi.mock('../../i18n', () => ({ default: { t: (key: string) => key } }));
vi.mock('../../../store', () => ({ store: { dispatch: vi.fn() } }));
vi.mock('../../../store/slices/roomSettingsSlice', () => ({}));
vi.mock('../../utils', () => ({ isUserRecorder: () => false }));
vi.mock('../../libs/cryptoMessages', () => ({}));
vi.mock('../../libs/AudioActivityManager', () => ({ destroyAudioManager: vi.fn() }));
vi.mock('../../libs/idb', () => ({ deleteRoomDB: async () => {} }));
vi.mock('../../livekit/utils', () => ({}));
vi.mock('../../hooks/useLeaveGuard', () => ({ suppressLeaveGuard: vi.fn() }));
vi.mock('../../../components/translation-transcription/helpers/apiConnections', () => ({}));
vi.mock('../../../components/chat/utils', () => ({}));
vi.mock('../../../components/breakout-room/utils/breakoutRoom', () => ({}));
vi.mock('../../../components/shared-notepad/NotepadController', () => ({
  getNotepadController: () => ({ destroy: vi.fn() }),
}));
vi.mock('../../../components/whiteboard/collab', () => ({
  getWhiteboardController: () => ({ destroy: vi.fn() }),
}));

afterEach(() => {
  vi.useRealTimers();
  vi.clearAllMocks();
});

it('stops PING and roster timers immediately and preserves the first termination reason', async () => {
  vi.useFakeTimers();
  const error = vi.fn();
  const close = vi.fn().mockResolvedValue(undefined);
  const conn = new ConnectNats(
    [],
    'test',
    'room',
    'user',
    'stream',
    {} as NatsSubjects,
    error,
    vi.fn(),
    vi.fn(),
  );
  Object.assign(conn, { _nc: { isClosed: () => false, close } });
  conn['startPingToServer']();
  conn.startUsersSync();
  expect(enqueue).toHaveBeenCalledTimes(1);
  const reason = 'notifications.room-disconnected-participant-removed';
  const ending = conn.endSession(reason);
  expect(conn.endSession('notifications.room-disconnected-network-error')).toBe(ending);
  expect(close).toHaveBeenCalledTimes(1);
  await ending;
  conn.startUsersSync();
  await vi.advanceTimersByTimeAsync(180_000);
  expect(enqueue).toHaveBeenCalledTimes(1);
  expect(teardown).toHaveBeenCalledTimes(1);
  expect(error).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ text: reason }));
});
