import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ColoringPageStatusSection } from './ColoringPageStatusSection';

describe('ColoringPageStatusSection status bar', () => {
  it('shows every status with the current one checked and labeled', () => {
    render(<ColoringPageStatusSection status="in_progress" onStatusChange={vi.fn()} />);
    const radios = screen.getAllByRole('radio');
    expect(radios.map(radio => radio.getAttribute('aria-label'))).toEqual([
      'Not started',
      'Palette chosen',
      'In progress',
      'On hold',
      'Completed',
    ]);
    const current = screen.getByRole('radio', { name: 'In progress' });
    expect(current).toHaveAttribute('aria-checked', 'true');
    expect(current).toHaveTextContent('In progress');
    expect(screen.getByRole('radio', { name: 'On hold' })).toHaveTextContent('');
  });

  it('changes status in one tap', async () => {
    const onStatusChange = vi.fn();
    render(<ColoringPageStatusSection status="in_progress" onStatusChange={onStatusChange} />);
    await userEvent.click(screen.getByRole('radio', { name: 'Completed' }));
    expect(onStatusChange).toHaveBeenCalledWith('completed');
  });

  it('ignores taps on the current status', async () => {
    const onStatusChange = vi.fn();
    render(<ColoringPageStatusSection status="completed" onStatusChange={onStatusChange} />);
    await userEvent.click(screen.getByRole('radio', { name: 'Completed' }));
    expect(onStatusChange).not.toHaveBeenCalled();
  });
});
