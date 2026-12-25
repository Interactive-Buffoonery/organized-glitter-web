import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { makePage } from './coloringPageFixture';

const { executeMock } = vi.hoisted(() => ({
  executeMock: vi.fn(),
}));

import { useColoringPageMediumSelection } from '../useColoringPageMediumSelection';

const makeCommandExecutor = () => ({
  execute: executeMock,
  isPending: false,
});

describe('useColoringPageMediumSelection', () => {
  beforeEach(() => {
    executeMock.mockReset().mockResolvedValue(makePage({ mediumIds: ['medium-1'] }));
  });

  it('rolls back local selection on mutation failure', async () => {
    executeMock.mockResolvedValueOnce(null);
    const page = makePage({ mediumIds: ['existing-medium'] });
    const { result } = renderHook(() =>
      useColoringPageMediumSelection(page, makeCommandExecutor())
    );

    await waitFor(() => expect(result.current.selectedMediumIds).toEqual(['existing-medium']));

    await act(async () => {
      await result.current.toggleMedium('medium-1', true);
    });

    expect(result.current.selectedMediumIds).toEqual(['existing-medium']);
  });

  it('accumulates rapid toggles before React rerenders', async () => {
    const page = makePage();
    const { result } = renderHook(() =>
      useColoringPageMediumSelection(page, makeCommandExecutor())
    );

    await act(async () => {
      const firstToggle = result.current.toggleMedium('medium-1', true);
      const secondToggle = result.current.toggleMedium('medium-2', true);
      await Promise.all([firstToggle, secondToggle]);
    });

    expect(result.current.selectedMediumIds).toEqual(['medium-1', 'medium-2']);
    expect(executeMock).toHaveBeenNthCalledWith(
      1,
      'page-1',
      { type: 'set-mediums', mediumIds: ['medium-1'] },
      { failureTitle: 'Coloring mediums did not save' }
    );
    expect(executeMock).toHaveBeenNthCalledWith(
      2,
      'page-1',
      { type: 'set-mediums', mediumIds: ['medium-1', 'medium-2'] },
      { failureTitle: 'Coloring mediums did not save' }
    );
  });
});
