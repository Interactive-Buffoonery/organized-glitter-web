import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { makePage } from './coloringPageFixture';

const { executeMock, notifyMock } = vi.hoisted(() => ({
  executeMock: vi.fn(),
  notifyMock: vi.fn(),
}));

vi.mock('@/lib/notifications', () => ({
  notify: notifyMock,
}));

import { useColoringPageLifecycleDates } from '../useColoringPageLifecycleDates';

const makeCommandExecutor = () => ({
  execute: executeMock,
  isPending: false,
});

describe('useColoringPageLifecycleDates', () => {
  beforeEach(() => {
    executeMock.mockReset().mockResolvedValue(makePage());
    notifyMock.mockReset();
  });

  it('preserves an unsaved sibling draft when the saved field resyncs', async () => {
    const page = makePage();
    const { result, rerender } = renderHook(
      ({ currentPage }) => useColoringPageLifecycleDates(currentPage, 'UTC', makeCommandExecutor()),
      { initialProps: { currentPage: page } }
    );

    act(() => {
      result.current.setStartedAtDraft('2026-04-01');
      result.current.setCompletedAtDraft('2026-04-27');
    });

    await act(async () => {
      await result.current.saveStartedAt();
    });

    expect(executeMock).toHaveBeenCalledWith(
      'page-1',
      { type: 'set-started-date', startedAt: '2026-04-01' },
      { failureTitle: 'Date did not save' }
    );

    rerender({
      currentPage: makePage({ startedAt: '2026-04-01' }),
    });

    await waitFor(() => expect(result.current.startedAtDraft).toBe('2026-04-01'));
    expect(result.current.completedAtDraft).toBe('2026-04-27');
  });
});
