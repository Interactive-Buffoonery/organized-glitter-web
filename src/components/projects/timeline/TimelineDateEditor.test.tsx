import '@testing-library/jest-dom/vitest';
import { act, render, screen } from '@testing-library/react';
import { useState, type ComponentProps } from 'react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import TimelineDateEditor, { type TimelineDateEditorState } from './TimelineDateEditor';

const TimelineDateEditorHarness = (
  props: Omit<ComponentProps<typeof TimelineDateEditor>, 'editorState' | 'onEditorStateChange'>
) => {
  const [editorState, setEditorState] = useState<TimelineDateEditorState | null>(null);
  return (
    <TimelineDateEditor {...props} editorState={editorState} onEditorStateChange={setEditorState} />
  );
};

const { updateDatesMutationState } = vi.hoisted(() => ({
  updateDatesMutationState: {
    mutate: vi.fn(),
    isPending: false,
  },
}));

vi.mock('@/hooks/mutations/useProjectDetailMutations', () => ({
  useUpdateProjectDatesSectionMutation: () => updateDatesMutationState,
}));

vi.mock('@/hooks/useUserTimezone', () => ({
  useUserTimezone: () => 'UTC',
}));

describe('TimelineDateEditor', () => {
  beforeEach(() => {
    updateDatesMutationState.mutate.mockClear();
    updateDatesMutationState.isPending = false;

    Element.prototype.hasPointerCapture ??= vi.fn(() => false);
    Element.prototype.setPointerCapture ??= vi.fn();
    Element.prototype.releasePointerCapture ??= vi.fn();
    Element.prototype.scrollIntoView ??= vi.fn();
  });

  afterEach(() => vi.restoreAllMocks());

  it.each([
    { value: null, isSet: false, formattedDisplay: null, visibleText: 'Not set' },
    {
      value: '2026-09-20',
      isSet: true,
      formattedDisplay: { day: 'Sep 20' },
      visibleText: 'Sep 20',
    },
    {
      value: '2025-09-20',
      isSet: true,
      formattedDisplay: { day: 'Sep 20', year: 2025 },
      visibleText: 'Sep 20, 2025',
    },
  ])('includes the visible date in the trigger name: $visibleText', props => {
    render(
      <TimelineDateEditorHarness
        dateKey="dateCompleted"
        label="Completed"
        projectId="project-123"
        {...props}
      />
    );

    expect(
      screen.getByRole('button', { name: `Edit Completed date: ${props.visibleText}` })
    ).toHaveTextContent(props.visibleText);
  });

  it('keeps the date draft open when the save fails', async () => {
    const user = userEvent.setup();
    updateDatesMutationState.mutate.mockImplementationOnce((_input, options) => {
      options?.onError?.(new Error('Invalid date'));
    });

    render(
      <TimelineDateEditorHarness
        dateKey="dateCompleted"
        label="Completed"
        value={null}
        projectId="project-123"
        isSet={false}
        formattedDisplay={null}
      />
    );

    await user.click(screen.getByRole('button', { name: 'Edit Completed date: Not set' }));
    await user.type(screen.getByRole('textbox', { name: 'Completed date' }), '9/20/2026');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    expect(screen.getByRole('textbox', { name: 'Completed date' })).toHaveValue('2026-09-20');
    expect(screen.getByRole('button', { name: 'Save' })).toBeVisible();
  });

  it('keeps an unsaved date while resizing across the phone and desktop breakpoint', async ({
    onTestFinished,
  }) => {
    const user = userEvent.setup();
    onTestFinished(() => vi.unstubAllGlobals());
    vi.stubGlobal('innerWidth', 390);

    render(
      <TimelineDateEditorHarness
        dateKey="dateCompleted"
        label="Completed"
        value={null}
        projectId="project-123"
        isSet={false}
        formattedDisplay={null}
      />
    );
    await user.click(screen.getByRole('button', { name: 'Edit Completed date: Not set' }));
    await user.type(screen.getByRole('textbox', { name: 'Completed date' }), '9/20/2026');

    act(() => {
      vi.stubGlobal('innerWidth', 1024);
      window.dispatchEvent(new Event('resize'));
    });
    expect(screen.getByRole('dialog')).toBeVisible();
    expect(screen.getByRole('textbox', { name: 'Completed date' })).toHaveValue('9/20/2026');
    expect(screen.getByRole('button', { name: 'Close' })).toBeVisible();

    act(() => {
      vi.stubGlobal('innerWidth', 390);
      window.dispatchEvent(new Event('resize'));
    });
    expect(screen.getByRole('textbox', { name: 'Completed date' })).toHaveValue('9/20/2026');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(updateDatesMutationState.mutate).toHaveBeenCalledWith(
      { projectId: 'project-123', dateCompleted: '2026-09-20' },
      { onSuccess: expect.any(Function) }
    );
  });

  it('does not carry an open date draft to another project', async () => {
    const user = userEvent.setup();
    const props = {
      dateKey: 'dateCompleted' as const,
      label: 'Completed',
      value: null,
      isSet: false,
      formattedDisplay: null,
    };
    const { rerender } = render(<TimelineDateEditorHarness {...props} projectId="project-a" />);
    await user.click(screen.getByRole('button', { name: 'Edit Completed date: Not set' }));
    await user.type(screen.getByRole('textbox', { name: 'Completed date' }), '9/20/2026');

    rerender(<TimelineDateEditorHarness {...props} projectId="project-b" />);

    expect(screen.queryByRole('textbox', { name: 'Completed date' })).not.toBeInTheDocument();
  });
});
