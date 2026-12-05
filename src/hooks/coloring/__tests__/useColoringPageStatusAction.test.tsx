import { renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ColoringPageDTO } from '@/services/pocketbase/coloring.service';

const { notifyStatusChangedMock } = vi.hoisted(() => ({ notifyStatusChangedMock: vi.fn() }));
vi.mock('@/lib/notifications', () => ({ notifyStatusChanged: notifyStatusChangedMock }));

import { useColoringPageStatusAction } from '../useColoringPageStatusAction';

const makePage = (overrides: Partial<ColoringPageDTO> = {}): ColoringPageDTO => ({
  id: 'page-1',
  bookId: 'book-1',
  pageNumber: 1,
  status: 'in_progress',
  photos: [],
  mediumIds: [],
  revealedSubject: '',
  revealedAt: '',
  startedAt: '',
  completedAt: '',
  createdAt: '2026-01-01',
  updatedAt: '2026-01-01',
  ...overrides,
});

const setup = (page: ColoringPageDTO, updated: ColoringPageDTO | null) => {
  const execute = vi.fn().mockResolvedValue(updated);
  const { result } = renderHook(() =>
    useColoringPageStatusAction(page, { execute, isPending: false } as never)
  );
  return { execute, changeStatus: result.current.changeStatus };
};

const undoLastChange = () => {
  const [, undo] = notifyStatusChangedMock.mock.calls.at(-1) as [string, () => void];
  undo();
};

describe('useColoringPageStatusAction', () => {
  beforeEach(() => notifyStatusChangedMock.mockReset());

  it('confirms the change and undoes it back to the previous status', async () => {
    const { execute, changeStatus } = setup(makePage(), makePage({ status: 'on_hold' }));
    await changeStatus('on_hold');
    expect(notifyStatusChangedMock).toHaveBeenCalledWith('On hold', expect.any(Function));
    undoLastChange();
    expect(execute).toHaveBeenLastCalledWith(
      'page-1',
      { type: 'set-status', status: 'in_progress', isUndo: true },
      { failureTitle: 'Status update failed' }
    );
  });

  it('clears a finish date the save filled in when undoing', async () => {
    const { execute, changeStatus } = setup(
      makePage(),
      makePage({ status: 'completed', completedAt: '2026-12-05' })
    );
    await changeStatus('completed');
    undoLastChange();
    expect(execute).toHaveBeenLastCalledWith(
      'page-1',
      { type: 'set-status', status: 'in_progress', completedAt: '', isUndo: true },
      expect.anything()
    );
  });

  it('does not offer undo when the save fails', async () => {
    const { changeStatus } = setup(makePage(), null);
    await changeStatus('on_hold');
    expect(notifyStatusChangedMock).not.toHaveBeenCalled();
  });
});
