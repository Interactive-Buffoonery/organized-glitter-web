import { useState } from 'react';
import userEvent from '@testing-library/user-event';
import { act, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { useCompletionStatusConfirmation } from '@/hooks/useCompletionStatusConfirmation';
import type { ColoringBookDTO } from '@/services/pocketbase/coloring.service';
import { ColoringBooksStatusOptions } from '@/types/pocketbase.types';
import { ColoringBookHero } from './ColoringBookHero';

describe('ColoringBookHero status pill', () => {
  it('shows the current label and library dot on a neutral trigger', () => {
    render(
      <ColoringBookHero
        book={{ status: 'in_stash', totalPages: 10 } as ColoringBookDTO}
        coverUrl=""
        inProgressPages={0}
        safeCompletedPages={0}
        safeCompletionPct={0}
        updatePending={false}
        onStatusChange={vi.fn()}
      />
    );
    const trigger = screen.getByRole('button', { name: 'Change book status: In library' });
    expect(trigger).toHaveClass('bg-card', 'text-foreground');
    expect(trigger.querySelector('span[aria-hidden="true"]')).toHaveClass('bg-orange-500');
    expect(trigger).toHaveClass('min-h-11', 'rounded-full');
  });
});

describe('ColoringBookHero completion prompt focus', () => {
  it.each(['Escape', 'Keep Completed', 'Change status'])(
    'returns focus to the status trigger after %s',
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
              safeCompletionPct={100}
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
      const trigger = screen.getByRole('button', { name: 'Change book status: Completed' });
      await user.click(trigger);
      await user.click(screen.getByRole('button', { name: 'In progress' }));
      expect(await screen.findByRole('alertdialog')).toBeInTheDocument();
      expect(trigger).toHaveAttribute('aria-expanded', 'false');
      if (action === 'Escape') await user.keyboard('{Escape}');
      else await user.click(screen.getByRole('button', { name: action }));
      await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
      await waitFor(() => expect(trigger).toHaveFocus());
      if (action === 'Change status') {
        expect(trigger).toHaveAttribute('aria-disabled', 'true');
        await user.keyboard('{Enter}');
        expect(trigger).toHaveAttribute('aria-expanded', 'false');
        await act(async () => finishSave?.());
        expect(trigger).toHaveTextContent('In progress');
        expect(trigger).toHaveFocus();
      } else expect(trigger).toHaveTextContent('Completed');
    }
  );
});
