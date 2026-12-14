import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  handleLeaveGuardBeforeUnload,
  resetLeaveGuardSuppression,
  suppressLeaveGuard,
} from '../useLeaveGuard';

afterEach(() => {
  resetLeaveGuardSuppression();
});

describe('useLeaveGuard', () => {
  it('calls preventDefault and sets returnValue when active', () => {
    const event = {
      preventDefault: vi.fn(),
      returnValue: undefined as unknown,
    } as unknown as BeforeUnloadEvent;

    handleLeaveGuardBeforeUnload(event);

    expect(event.preventDefault).toHaveBeenCalledTimes(1);
    expect(event.returnValue).toBe('');
  });

  it('does not block unload after suppressLeaveGuard is called', () => {
    suppressLeaveGuard();

    const event = {
      preventDefault: vi.fn(),
      returnValue: undefined as unknown,
    } as unknown as BeforeUnloadEvent;

    handleLeaveGuardBeforeUnload(event);

    expect(event.preventDefault).not.toHaveBeenCalled();
    expect(event.returnValue).toBeUndefined();
  });
});
