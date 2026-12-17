import { render, screen, fireEvent } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { StatusChips } from './StatusChips';
import { formatKitCardDate, formatKitMetadata, formatLibraryDate } from './libraryPresentation';

describe('library presentation', () => {
  it('keeps All, hides zero counts and wires the full status label', () => {
    const onChange = vi.fn();
    render(
      <StatusChips
        value="all"
        onChange={onChange}
        options={[
          { value: 'all', label: 'All', count: 0 },
          { value: 'progress', label: 'In progress', count: 12 },
          { value: 'wishlist', label: 'Wishlist', count: 0 },
        ]}
      />
    );
    expect(screen.getByRole('button', { name: 'All 0' })).toHaveTextContent('All 0');
    expect(screen.queryByRole('button', { name: /Wishlist/ })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'In progress 12' }));
    expect(onChange).toHaveBeenCalledWith('progress');
  });
  it('keeps a selected zero-count chip so it can be deselected', () => {
    const onChange = vi.fn();
    render(
      <StatusChips
        value={['wishlist']}
        onChange={onChange}
        options={[
          { value: 'all', label: 'All', count: 3 },
          { value: 'wishlist', label: 'Wishlist', count: 0 },
        ]}
      />
    );
    fireEvent.click(screen.getByRole('button', { name: 'Wishlist 0' }));
    expect(onChange).toHaveBeenCalledWith('wishlist');
  });
  it('formats a short date and today without shifting date-only values', () => {
    expect(formatLibraryDate('2026-10-18', new Date(2026, 9, 20))).toBe('Oct 18');
    expect(formatLibraryDate('2026-10-20', new Date(2026, 9, 20))).toBe('Today');
    expect(formatLibraryDate('invalid')).toBe('');
  });
  it.each([
    ['completed', '2024-09-30', 'Finished Sep 30, 2024'],
    ['completed', undefined, ''],
    ['progress', '2024-09-30', 'Last updated Oct 3, 2024'],
  ] as const)(
    'labels the card date for %s with finish date %s',
    (status, dateCompleted, expected) => {
      const result = formatKitCardDate(
        { status, dateCompleted, updatedAt: '2024-10-03', createdAt: '2024-09-01' },
        new Date(2026, 9, 20)
      );
      expect(result ? `${result.label} ${result.date}` : '').toBe(expected);
    }
  );
  it('joins only available kit metadata', () => {
    expect(
      formatKitMetadata({ company: 'Company', width: 50, height: 70, drillShape: 'round' })
    ).toBe('Company · 50 × 70 cm · Round');
    expect(formatKitMetadata({ company: '', width: 50 })).toBe('');
    expect(formatKitMetadata({ drillShape: 'square' })).toBe('Square');
  });
});
