import { Suspense, startTransition, useState, useLayoutEffect } from 'react';
import { render } from '@testing-library/react';
import { act } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ColoringPageDTO } from '@/services/pocketbase/coloring.service';

const { executeMock, isPendingMock } = vi.hoisted(() => ({
  executeMock: vi.fn(),
  isPendingMock: { current: false },
}));

import { useColoringPageMysteryReveal } from '../useColoringPageMysteryReveal';

const makePage = (overrides: Partial<ColoringPageDTO> = {}): ColoringPageDTO => ({
  id: 'page-1',
  bookId: 'book-1',
  pageNumber: 1,
  status: 'not_started',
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

const makeCommandExecutor = () => ({
  execute: executeMock,
  isPending: isPendingMock.current,
});

describe('useColoringPageMysteryReveal', () => {
  beforeEach(() => {
    executeMock.mockReset().mockResolvedValue(makePage({ revealedSubject: 'Dragon' }));
    isPendingMock.current = false;
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('submits the visible page draft while a different page render is suspended', async () => {
    const pending = new Promise<void>(() => {});
    let update!: (page: ColoringPageDTO) => void;
    let current!: ReturnType<typeof useColoringPageMysteryReveal>;
    let attempted = false;
    const Suspend = ({ active }: { active: boolean }) => {
      if (active) {
        attempted = true;
        throw pending;
      }
      return null;
    };
    const Reveal = ({ page }: { page: ColoringPageDTO }) => {
      const reveal = useColoringPageMysteryReveal(page, makeCommandExecutor(), 'UTC');
      // Publish only committed handlers, like the visible Save button.
      useLayoutEffect(() => {
        current = reveal;
      });
      return null;
    };
    const Harness = () => {
      const [page, setPage] = useState(makePage());
      update = setPage;
      return (
        <>
          <Reveal page={page} />
          <Suspend active={page.id === 'page-2'} />
        </>
      );
    };
    render(
      <Suspense fallback="Loading">
        <Harness />
      </Suspense>
    );
    act(() => {
      current.startRevealEditing();
      current.setRevealedSubject('Visible draft');
    });
    await act(async () => {
      startTransition(() => update(makePage({ id: 'page-2', revealedSubject: 'Other page' })));
    });
    expect(attempted).toBe(true);
    await act(async () => {
      await current.submitReveal();
    });
    expect(executeMock).toHaveBeenCalledWith(
      'page-1',
      expect.objectContaining({ revealedSubject: 'Visible draft' }),
      { failureTitle: 'Reveal failed' }
    );
    act(() => update(makePage()));
  });

  const renderReveal = (page: ColoringPageDTO, userTimezone = 'UTC') => {
    let current!: ReturnType<typeof useColoringPageMysteryReveal>;
    const Reveal = () => {
      current = useColoringPageMysteryReveal(page, makeCommandExecutor(), userTimezone);
      return null;
    };
    render(<Reveal />);
    return () => current;
  };

  it('saves the subject without guessing a reveal date', async () => {
    const reveal = renderReveal(makePage({ revealedAt: '' }));
    act(() => {
      reveal().startRevealEditing();
      reveal().setRevealedSubject('Owl');
    });
    await act(async () => {
      await reveal().submitReveal();
    });
    expect(executeMock).toHaveBeenCalledWith(
      'page-1',
      { type: 'reveal-mystery', revealedSubject: 'Owl', revealedAt: '' },
      { failureTitle: 'Reveal failed' }
    );
  });

  it('saves an edited reveal date', async () => {
    const reveal = renderReveal(
      makePage({ revealedSubject: 'Elf', revealedAt: '2026-12-05T10:00:00.000Z' })
    );
    act(() => reveal().startRevealEditing());
    expect(reveal().revealedDate).toBe('2026-12-05');
    act(() => reveal().setRevealedDate('2026-11-20'));
    await act(async () => {
      await reveal().submitReveal();
    });
    expect(executeMock).toHaveBeenCalledWith(
      'page-1',
      expect.objectContaining({ revealedSubject: 'Elf', revealedAt: '2026-11-20T12:00:00.000Z' }),
      { failureTitle: 'Reveal failed' }
    );
  });

  it('keeps the original reveal time when the date is unchanged', async () => {
    const reveal = renderReveal(
      makePage({ revealedSubject: 'Elf', revealedAt: '2026-12-05T10:00:00.000Z' })
    );
    act(() => {
      reveal().startRevealEditing();
      reveal().setRevealedSubject('Elf in foliage');
    });
    await act(async () => {
      await reveal().submitReveal();
    });
    expect(executeMock).toHaveBeenCalledWith(
      'page-1',
      expect.objectContaining({
        revealedSubject: 'Elf in foliage',
        revealedAt: '2026-12-05T10:00:00.000Z',
      }),
      { failureTitle: 'Reveal failed' }
    );
  });

  it('saves an edited reveal date as noon in the user timezone', async () => {
    const reveal = renderReveal(
      makePage({ revealedSubject: 'Elf', revealedAt: '2026-12-05T10:00:00.000Z' }),
      'America/Los_Angeles'
    );
    act(() => {
      reveal().startRevealEditing();
      reveal().setRevealedDate('2026-11-20');
    });
    await act(async () => {
      await reveal().submitReveal();
    });
    expect(executeMock).toHaveBeenCalledWith(
      'page-1',
      expect.objectContaining({ revealedAt: '2026-11-20T20:00:00.000Z' }),
      { failureTitle: 'Reveal failed' }
    );
  });

  it('prefills the reveal day in the user timezone and keeps the original time', async () => {
    const reveal = renderReveal(
      makePage({ revealedSubject: 'Elf', revealedAt: '2026-12-05 03:00:00.000Z' }),
      'America/Los_Angeles'
    );
    act(() => {
      reveal().startRevealEditing();
      reveal().setRevealedSubject('Elf in foliage');
    });
    expect(reveal().revealedDate).toBe('2026-12-04');
    await act(async () => {
      await reveal().submitReveal();
    });
    expect(executeMock).toHaveBeenCalledWith(
      'page-1',
      expect.objectContaining({ revealedAt: '2026-12-05 03:00:00.000Z' }),
      { failureTitle: 'Reveal failed' }
    );
  });
});
