import userEvent from '@testing-library/user-event';
import { render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ColoringPageStatusSection } from './ColoringPageStatusSection';

describe('ColoringPageStatusSection', () => {
  it('shows every page status in order with the current one selected', async () => {
    render(<ColoringPageStatusSection status="in_progress" onStatusChange={vi.fn()} />);
    await userEvent.click(screen.getByRole('button', { name: 'Page status: In progress' }));
    const picker = within(await screen.findByRole('dialog', { name: 'Page status' }));
    expect(picker.getAllByRole('button').map(button => button.textContent)).toEqual([
      'Not started',
      'Palette chosen',
      'In progress',
      'On hold',
      'Completed',
    ]);
    expect(picker.getByRole('button', { name: 'In progress' })).toHaveAttribute(
      'aria-pressed',
      'true'
    );
  });
});
