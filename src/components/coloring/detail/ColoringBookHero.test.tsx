import { useState } from 'react';
import userEvent from '@testing-library/user-event';
import { act, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { useCompletionStatusConfirmation } from '@/hooks/useCompletionStatusConfirmation';
import type { ColoringBookDTO } from '@/services/pocketbase/coloring.service';
import { ColoringBooksStatusOptions } from '@/types/pocketbase.types';
import { ColoringBookHero } from './ColoringBookHero';

describe('ColoringBookHero status picker', () => {
  it('offers every book status and marks the current one', async () => {
    const user = userEvent.setup();
    render(
      <ColoringBookHero
        book={{ status: 'in_stash', totalPages: 10 } as ColoringBookDTO}
        coverUrl=""
        updatePending={false}
        onStatusChange={vi.fn()}
      />
    );
    await user.click(screen.getByRole('button', { name: 'Book status: In library' }));
    expect(
      screen.getAllByRole('button', { pressed: true }).map(button => button.textContent)
    ).toStrictEqual(['In library']);
    expect(
      screen.getAllByRole('button', { pressed: false }).map(button => button.textContent)
    ).toStrictEqual(['Wishlist', 'Purchased', 'In progress', 'Completed', 'Archived', 'Destashed']);
  });
});

describe('ColoringBookHero completion prompt focus', () => {
  it.each(['Escape', 'Keep Completed', 'Change status'])(
    'returns focus to the book picker after %s',
    async action => {
      const user = userEvent.setup();
      let finishSave: (() => void) | undefined;
      const save = new Promise<void>(resolve => {
        finishSave = resolve;
      });
      const Harness = () => {
        const [pending, setPending] = useState(false);
        const [status, setStatus] = useState(ColoringBooksStatusOptions.completed);
        const { confirm, dialog, triggerRef } = useCompletionStatusConfirmation({
          countsAsFinished: false,
        });
        return (
          <>
            <ColoringBookHero
              book={{ status, totalPages: 10, dateCompleted: '2026-01-01' } as ColoringBookDTO}
              coverUrl=""
              triggerRef={triggerRef}
              updatePending={pending}
              onStatusChange={async next => {
                if (await confirm()) {
                  setPending(true);
                  await save;
                  setStatus(next);
                  setPending(false);
                }
              }}
            />
            {dialog}
          </>
        );
      };
      render(<Harness />);
      const picker = screen.getByRole('button', { name: 'Book status: Completed' });
      await user.click(picker);
      await user.click(screen.getByRole('button', { name: 'In progress' }));
      expect(await screen.findByRole('alertdialog')).toBeInTheDocument();
      if (action === 'Escape') await user.keyboard('{Escape}');
      else await user.click(screen.getByRole('button', { name: action }));
      await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
      await waitFor(() => expect(picker).toHaveFocus());
      if (action === 'Change status') {
        expect(picker).toHaveAttribute('aria-disabled', 'true');
        await act(async () => finishSave?.());
        expect(picker).toHaveAccessibleName('Book status: In progress');
        expect(picker).toHaveFocus();
      } else expect(picker).toHaveAccessibleName('Book status: Completed');
    }
  );
});
