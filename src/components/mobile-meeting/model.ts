import type { IVisibleParticipantInfo } from '../../store/slices/interfaces/participant';

export function meetingLayout(
  people: IVisibleParticipantInfo[],
  localId: string,
  speakingIds: string[],
  pinnedId?: string,
  recentId?: string,
) {
  const present = people.filter((p) => !p.waitForApproval);
  const me = present.find((p) => p.userId === localId);
  const others = present.filter((p) => p !== me);
  const byId = (id?: string) => present.find((p) => p.userId === id);
  const speaker = speakingIds.map(byId).find(Boolean);
  const main = byId(pinnedId) ?? speaker ?? byId(recentId) ?? others[0] ?? me;
  const strip = [...new Set([speaker, main, ...others])]
    .filter((p): p is IVisibleParticipantInfo => !!p && p !== me)
    .slice(0, me ? 2 : 3);
  if (me) strip.push(me);
  return { main, strip, present };
}

export function duration(seconds: number, withHours = false) {
  const s = Math.max(0, Math.floor(seconds));
  const parts = [Math.floor(s / 60) % 60, s % 60];
  if (s >= 3600 || withHours) parts.unshift(Math.floor(s / 3600));
  return parts.map((n) => n.toString().padStart(2, '0')).join(':');
}

export function lensName(facing?: string, label?: string) {
  if (facing === 'user') return '前置';
  if (facing === 'environment') return '后置';
  if (/front|前置|前摄|面容/i.test(label ?? '')) return '前置';
  if (/back|rear|后置|后摄|背面/i.test(label ?? '')) return '后置';
  return '';
}

export function nextCamera<T extends { deviceId: string; label: string }>(
  devices: T[],
  currentId: string,
  lens: string,
) {
  if (devices.length < 2) return;
  const index = devices.findIndex((d) => d.deviceId === currentId);
  const opposite = lens === '前置' ? '后置' : '前置';
  return (
    (lens && devices.find((d) => d.deviceId !== currentId && lensName('', d.label) === opposite)) ||
    (index >= 0 ? devices[(index + 1) % devices.length] : undefined)
  );
}
