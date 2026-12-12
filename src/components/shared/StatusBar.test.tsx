import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {
  CheckmarkCircle02Icon,
  Clock01Icon,
  DashedLineCircleIcon,
} from '@hugeicons/core-free-icons';
import { describe, expect, it, vi } from 'vitest';
import { StatusBar, type StatusBarOption } from './StatusBar';

type Status = 'todo' | 'doing' | 'done' | 'shelved';

const options: StatusBarOption<Status>[] = [
  {
    value: 'todo',
    label: 'To do',
    icon: DashedLineCircleIcon,
    dotClassName: 'bg-muted-foreground',
  },
  {
    value: 'doing',
    label: 'Doing',
    icon: Clock01Icon,
    dotClassName: 'bg-sky-500',
    iconClassName: 'text-sky-600',
  },
  {
    value: 'done',
    label: 'Done',
    icon: CheckmarkCircle02Icon,
    dotClassName: 'bg-emerald-500',
    iconClassName: 'text-emerald-600',
  },
];
const shelved: StatusBarOption<Status> = {
  value: 'shelved',
  label: 'Shelved',
  icon: DashedLineCircleIcon,
  dotClassName: 'bg-muted-foreground',
};

const renderBar = (props: Partial<Parameters<typeof StatusBar<Status>>[0]> = {}) => {
  const onValueChange = vi.fn();
  const barProps = {
    label: 'Test status',
    options,
    current: options[1],
    onValueChange,
    ...props,
  };
  const { rerender } = render(<StatusBar {...barProps} />);
  return {
    onValueChange,
    caption: screen.getByTestId('status-bar-caption'),
    disable: (saving?: boolean) => rerender(<StatusBar {...barProps} disabled saving={saving} />),
  };
};

describe('StatusBar', () => {
  it('lists the status options and identifies the current status', () => {
    const { caption } = renderBar();
    expect(screen.getByRole('radiogroup', { name: 'Test status' })).toBeInTheDocument();
    expect(
      screen.getAllByRole('radio').map(radio => radio.getAttribute('aria-label'))
    ).toStrictEqual(['To do', 'Doing', 'Done']);
    expect(screen.getByRole('radio', { name: 'Doing' })).toHaveAttribute('aria-checked', 'true');
    expect(caption.textContent).toBe('Doing');
  });

  it('tints only the current status icon', () => {
    renderBar();
    const icon = (name: string) => screen.getByRole('radio', { name }).querySelector('svg');
    expect(icon('Doing')).toHaveClass('text-sky-600');
    expect(icon('Done')).not.toHaveClass('text-emerald-600');
  });

  it('previews the hovered status in the caption and a tooltip', async () => {
    const user = userEvent.setup();
    const { caption } = renderBar();
    await user.hover(screen.getByRole('radio', { name: 'Done' }));
    expect(caption).toHaveTextContent('Set to Done');
    expect(await screen.findByRole('tooltip')).toHaveTextContent('Done');
    await user.unhover(screen.getByRole('radio', { name: 'Done' }));
    expect(caption).toHaveTextContent('Doing');
  });

  it('previews the keyboard-focused status', async () => {
    const user = userEvent.setup();
    const { caption } = renderBar();
    await user.tab();
    expect(screen.getByRole('radio', { name: 'Doing' })).toHaveFocus();
    expect(caption).toHaveTextContent('Doing');
    await user.keyboard('{ArrowRight}');
    expect(caption).toHaveTextContent('Set to Done');
  });

  it('changes status only when enabled without a trigger ref', async () => {
    const user = userEvent.setup();
    const { onValueChange, disable } = renderBar();
    const done = screen.getByRole('radio', { name: 'Done' });
    await user.click(screen.getByRole('radio', { name: 'Doing', checked: true }));
    expect(onValueChange).toHaveBeenCalledTimes(0);

    await user.click(done);
    expect(onValueChange).toHaveBeenCalledExactlyOnceWith('done');

    disable();
    const todo = screen.getByRole('radio', { name: 'To do' });
    await user.click(todo);
    expect(todo).toHaveAttribute('aria-disabled', 'true');
    expect(screen.getByRole('status')).toHaveTextContent('Saving status');
    expect(onValueChange.mock.calls).toStrictEqual([['done']]);

    disable(false);
    expect(todo).toHaveAttribute('aria-disabled', 'true');
    expect(screen.getByRole('status')).toBeEmptyDOMElement();
  });

  it('shows a status outside the bar in the caption with nothing checked', () => {
    const { caption } = renderBar({
      current: shelved,
      trailing: <button type="button">More</button>,
    });
    expect(caption).toHaveTextContent('Shelved');
    expect(
      screen.getAllByRole('radio').every(radio => radio.getAttribute('aria-checked') === 'false')
    ).toBe(true);
    expect(screen.getByRole('button', { name: 'More' })).toBeInTheDocument();
  });

  it('offers statuses outside the bar from the More menu', async () => {
    const user = userEvent.setup();
    const { onValueChange, caption } = renderBar({ more: [shelved] });
    await user.click(screen.getByRole('button', { name: 'More statuses' }));
    await user.click(screen.getByRole('menuitem', { name: 'Shelved' }));
    expect(onValueChange).toHaveBeenCalledExactlyOnceWith('shelved');
    expect(caption).toHaveTextContent('Doing');
  });

  it('marks the current More status and does not reselect it', async () => {
    const user = userEvent.setup();
    const { onValueChange } = renderBar({ current: shelved, more: [shelved] });
    await user.click(screen.getByRole('button', { name: 'More statuses' }));
    const item = screen.getByRole('menuitem', { name: /Shelved/ });
    expect(item).toContainElement(screen.getByLabelText('Current status'));
    await user.click(item);
    expect(onValueChange).not.toHaveBeenCalled();
  });
});
