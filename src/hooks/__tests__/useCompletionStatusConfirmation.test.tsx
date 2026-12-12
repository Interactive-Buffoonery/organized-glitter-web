import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useRef, useState } from 'react';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { ColoringPageStatusSection } from '@/components/coloring/detail/page/ColoringPageStatusSection';
import StatusDropdown from '@/components/projects/StatusDropdown';
import {
  needsCompletionStatusConfirmation,
  useCompletionStatusConfirmation,
} from '../useCompletionStatusConfirmation';

describe('completion status confirmation', () => {
  beforeAll(() => {
    Element.prototype.hasPointerCapture ??= vi.fn(() => false);
    Element.prototype.scrollIntoView ??= vi.fn();
  });

  it.each([
    ['completed', 'progress', '2026-01-01', true],
    ['completed', 'archived', '2026-01-01', false],
    ['completed', 'destashed', '2026-01-01', false],
    ['completed', 'completed', '2026-01-01', false],
    ['progress', 'wishlist', '2026-01-01', false],
    ['completed', 'progress', '', false],
  ])('guards %s to %s', (current, next, date, expected) => {
    expect(needsCompletionStatusConfirmation(current, next, date)).toBe(expected);
  });

  const renderPrompt = (countsAsFinished?: boolean) => {
    const resolved = vi.fn();
    const Harness = () => {
      const { confirm, dialog, triggerRef } = useCompletionStatusConfirmation({ countsAsFinished });
      return (
        <>
          <button type="button" aria-expanded="true">
            Other popup
          </button>
          <button type="button" ref={triggerRef}>
            Status
          </button>
          <button type="button" onClick={() => void confirm().then(resolved)}>
            Ask
          </button>
          {dialog}
        </>
      );
    };
    render(<Harness />);
    return resolved;
  };

  it('leaves out the finished claim for records that stats do not count', async () => {
    renderPrompt(false);
    await userEvent.click(screen.getByRole('button', { name: 'Ask' }));
    expect(await screen.findByText(/completion date will be kept/)).toBeInTheDocument();
    expect(screen.queryByText(/still counts as finished/)).not.toBeInTheDocument();
  });

  it('applies unguarded changes synchronously and cancels guarded changes', async () => {
    const apply = vi.fn();
    const Harness = () => {
      const { requestChange, dialog } = useCompletionStatusConfirmation();
      const initialStatus = useRef('wishlist');
      return (
        <>
          <button
            type="button"
            onClick={() => {
              void requestChange(
                'completed',
                'progress',
                '2026-01-01',
                apply,
                initialStatus.current
              );
              if (initialStatus.current === 'wishlist') expect(apply).toHaveBeenCalledTimes(1);
              initialStatus.current = 'completed';
            }}
          >
            Change
          </button>
          {dialog}
        </>
      );
    };
    render(<Harness />);
    await userEvent.click(screen.getByRole('button', { name: 'Change', exact: true }));
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Change', exact: true }));
    await userEvent.click(screen.getByRole('button', { name: 'Keep Completed' }));
    expect(apply).toHaveBeenCalledTimes(1);
  });

  it('keeps project status focused and blocks keyboard changes during a save', async () => {
    const save = vi.fn();
    const Harness = () => {
      const { confirm, dialog, triggerRef } = useCompletionStatusConfirmation();
      const [saving, setSaving] = useState(false);
      return (
        <>
          <StatusDropdown
            currentStatus="completed"
            triggerRef={triggerRef}
            variant="pill"
            disabled={saving}
            onStatusChange={status => {
              void confirm().then(confirmed => {
                if (!confirmed) return;
                save(status);
                setSaving(true);
              });
            }}
          />
          {dialog}
        </>
      );
    };
    render(<Harness />);
    const user = userEvent.setup();
    const trigger = screen.getByRole('combobox', { name: 'Change project status' });
    await user.click(trigger);
    await user.click(screen.getByRole('option', { name: /^on hold$/i }));
    await user.click(await screen.findByRole('button', { name: 'Change status' }));
    await waitFor(() => expect(trigger).toHaveFocus());
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(trigger).toHaveAttribute('aria-disabled', 'true');

    await user.keyboard('{Enter}');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    await user.keyboard('o');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(save).toHaveBeenCalledExactlyOnceWith('onhold');
  });

  it('refocuses the page status picker and blocks another pick during a save', async () => {
    const save = vi.fn();
    const Harness = () => {
      const { confirm, dialog, triggerRef } = useCompletionStatusConfirmation();
      const [saving, setSaving] = useState(false);
      return (
        <>
          <ColoringPageStatusSection
            status="completed"
            triggerRef={triggerRef}
            disabled={saving}
            saving={saving}
            onStatusChange={status => {
              void confirm().then(confirmed => {
                if (!confirmed) return;
                save(status);
                setSaving(true);
              });
            }}
          />
          {dialog}
        </>
      );
    };
    render(<Harness />);
    const user = userEvent.setup();
    const trigger = screen.getByRole('button', { name: 'Page status: Completed' });
    await user.click(trigger);
    await user.click(await screen.findByRole('button', { name: 'On hold' }));
    await user.click(await screen.findByRole('button', { name: 'Change status' }));
    await waitFor(() => expect(trigger).toHaveFocus());
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(trigger).toHaveAttribute('aria-disabled', 'true');

    expect(screen.getByRole('status')).toHaveTextContent('Saving status…');
    await user.keyboard('{Enter}');
    expect(screen.queryByRole('dialog', { name: 'Page status' })).not.toBeInTheDocument();
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(save).toHaveBeenCalledExactlyOnceWith('on_hold');
  });

  it('does not reopen a menu that a save closed', async () => {
    const onStatusChange = vi.fn();
    const { rerender } = render(
      <StatusDropdown currentStatus="completed" onStatusChange={onStatusChange} />
    );
    await userEvent.click(screen.getByRole('combobox', { name: 'Change project status' }));
    expect(screen.getByRole('listbox')).toBeInTheDocument();
    // Radix defers close autofocus until the next timer tick.
    vi.useFakeTimers();
    try {
      rerender(
        <StatusDropdown currentStatus="completed" onStatusChange={onStatusChange} disabled />
      );
      expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
      rerender(<StatusDropdown currentStatus="completed" onStatusChange={onStatusChange} />);
      await act(async () => vi.runOnlyPendingTimersAsync());
      expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  it.each([
    ['Keep Completed', false],
    ['Change status', true],
  ] as const)('%s resolves the pending change and restores focus', async (label, expected) => {
    render(<div role="listbox" aria-label="Unrelated" />);
    const resolved = renderPrompt();
    await userEvent.click(screen.getByRole('button', { name: 'Ask' }));
    expect(await screen.findByRole('alertdialog')).toHaveTextContent(
      "Did you mean to change this project's status? The completion date will be kept and this project still counts as finished."
    );
    await userEvent.click(screen.getByRole('button', { name: label }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Status' })).toHaveFocus());
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(resolved).toHaveBeenCalledExactlyOnceWith(expected);
  });
});
