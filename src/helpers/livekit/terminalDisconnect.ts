import { DisconnectReason } from 'livekit-client';

// Preserve the media server's reason even when its event beats SESSION_ENDED.
export function terminalDisconnectKey(reason?: DisconnectReason) {
  switch (reason) {
    case DisconnectReason.PARTICIPANT_REMOVED:
      return 'notifications.room-disconnected-participant-removed';
    case DisconnectReason.ROOM_CLOSED:
    case DisconnectReason.ROOM_DELETED:
      return 'notifications.room-disconnected-room-ended';
    case DisconnectReason.DUPLICATE_IDENTITY:
      return 'notifications.room-disconnected-duplicate-entry';
    default:
      return undefined;
  }
}
