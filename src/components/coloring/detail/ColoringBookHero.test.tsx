import { useState } from 'react';
import userEvent from '@testing-library/user-event';
import { act, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { useCompletionStatusConfirmation } from '@/hooks/useCompletionStatusConfirmation';
import type { ColoringBookDTO } from '@/services/pocketbase/coloring.service';
import { ColoringBooksStatusOptions } from '@/types/pocketbase.types';
import { ColoringBookHero } from './ColoringBookHero';

describe('ColoringBookHero status bar', () => {
  it('shows everyday statuses as icons and keeps Archived and Destashed in More', async () => {
    const user = userEvent.setup();
    render(
      <ColoringBookHero
        book={{ status: 'in_stash', totalPages: 10 } as ColoringBookDTO}
        coverUrl=""
        inProgressPages={0}
        safeCompletedPages={0}
        updatePending={false}
        onStatusChange={vi.fn()}
      />
    );
    expect(screen.getByRole('radiogroup', { name: 'Book status' })).toBeInTheDocument();
    expect(screen.getAllByRole('radio').map(radio => radio.getAttribute('aria-label'))).toEqual([
      'Wishlist',
      'Purchased',
      'In library',
      'In progress',
      'Completed',
    ]);
    expect(screen.getByRole('radio', { name: 'In library' })).toHaveAttribute(
      'aria-checked',
      'true'
    );
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'More statuses' }));
    expect(screen.getAllByRole('menuitem').map(item => item.textContent)).toEqual([
      'Archived',
      'Destashed',
    ]);
  });
});

describe('ColoringBookHero completion prompt focus', () => {
  it.each(['Escape', 'Keep Completed', 'Change status'])(
    'returns focus to the clicked status after %s',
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
              inProgressPages={0}
              safeCompletedPages={10}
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
      const completed = screen.getByRole('radio', { name: 'Completed' });
      const inProgress = screen.getByRole('radio', { name: 'In progress' });
      await user.click(inProgress);
      expect(await screen.findByRole('alertdialog')).toBeInTheDocument();
      if (action === 'Escape') await user.keyboard('{Escape}');
      else await user.click(screen.getByRole('button', { name: action }));
      await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
      await waitFor(() => expect(inProgress).toHaveFocus());
      if (action === 'Change status') {
        expect(inProgress).toHaveAttribute('aria-disabled', 'true');
        await act(async () => finishSave?.());
        expect(inProgress).toHaveAttribute('aria-checked', 'true');
        expect(inProgress).toHaveFocus();
      } else expect(completed).toHaveAttribute('aria-checked', 'true');
    }
  );
});
