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
    textClassName: 'text-muted-foreground',
  },
  { value: 'doing', label: 'Doing', icon: Clock01Icon, textClassName: 'text-sky-600' },
  { value: 'done', label: 'Done', icon: CheckmarkCircle02Icon, textClassName: 'text-emerald-600' },
];
const shelved: StatusBarOption<Status> = {
  value: 'shelved',
  label: 'Shelved',
  icon: DashedLineCircleIcon,
  textClassName: 'text-muted-foreground',
};

const renderBar = (props: Partial<Parameters<typeof StatusBar<Status>>[0]> = {}) => {
  const onValueChange = vi.fn();
  render(
    <StatusBar
      label="Test status"
      options={options}
      current={options[1]}
      onValueChange={onValueChange}
      {...props}
    />
  );
  return { onValueChange, caption: screen.getByTestId('status-bar-caption') };
};

describe('StatusBar', () => {
  it('lists every option as a radio with the current one checked', () => {
    renderBar();
    expect(screen.getByRole('radiogroup', { name: 'Test status' })).toBeInTheDocument();
    expect(screen.getAllByRole('radio').map(radio => radio.getAttribute('aria-label'))).toEqual([
      'To do',
      'Doing',
      'Done',
    ]);
    expect(screen.getByRole('radio', { name: 'Doing' })).toHaveAttribute('aria-checked', 'true');
  });

  it('names the current status below the bar', () => {
    const { caption } = renderBar();
    expect(caption).toHaveTextContent('Doing');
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

  it('changes status in one tap and records the trigger', async () => {
    const triggerRef = { current: null as HTMLButtonElement | null };
    const { onValueChange } = renderBar({ triggerRef });
    const done = screen.getByRole('radio', { name: 'Done' });
    await userEvent.click(done);
    expect(onValueChange).toHaveBeenCalledWith('done');
    expect(triggerRef.current).toBe(done);
  });

  it('ignores the current status and changes while disabled', async () => {
    const { onValueChange } = renderBar({ disabled: true });
    await userEvent.click(screen.getByRole('radio', { name: 'Doing' }));
    await userEvent.click(screen.getByRole('radio', { name: 'Done' }));
    expect(onValueChange).not.toHaveBeenCalled();
    expect(screen.getByRole('radio', { name: 'Done' })).toHaveAttribute('aria-disabled', 'true');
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
});
