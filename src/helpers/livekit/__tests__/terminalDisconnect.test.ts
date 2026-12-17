import { DisconnectReason } from 'livekit-client';
import { describe, expect, it } from 'vitest';
import { terminalDisconnectKey } from '../terminalDisconnect';

describe('hybrid terminal disconnect', () => {
  it.each([
    [DisconnectReason.PARTICIPANT_REMOVED, 'participant-removed'],
    [DisconnectReason.ROOM_DELETED, 'room-ended'],
    [DisconnectReason.ROOM_CLOSED, 'room-ended'],
    [DisconnectReason.DUPLICATE_IDENTITY, 'duplicate-entry'],
  ] as const)('preserves the message for reason %s', (reason, suffix) => {
    expect(terminalDisconnectKey(reason)).toBe('notifications.room-disconnected-' + suffix);
  });

  it.each([
    undefined,
    DisconnectReason.CLIENT_INITIATED,
    DisconnectReason.MIGRATION,
    DisconnectReason.SIGNAL_CLOSE,
    DisconnectReason.CONNECTION_TIMEOUT,
  ])('leaves transport recovery or voluntary leave in control for %s', (reason) => {
    expect(terminalDisconnectKey(reason)).toBeUndefined();
  });
});
