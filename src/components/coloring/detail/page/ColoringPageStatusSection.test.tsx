import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ColoringPageStatusSection } from './ColoringPageStatusSection';

describe('ColoringPageStatusSection', () => {
  it('shows every page status in order with the current one checked', () => {
    render(<ColoringPageStatusSection status="in_progress" onStatusChange={vi.fn()} />);
    expect(screen.getByRole('radiogroup', { name: 'Page status' })).toBeInTheDocument();
    expect(screen.getAllByRole('radio').map(radio => radio.getAttribute('aria-label'))).toEqual([
      'Not started',
      'Palette chosen',
      'In progress',
      'On hold',
      'Completed',
    ]);
    expect(screen.getByRole('radio', { name: 'In progress' })).toHaveAttribute(
      'aria-checked',
      'true'
    );
  });
});
