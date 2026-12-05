import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { ProjectFilterStatus } from '@/types/project';
import { FILTER_STATUS_ACTIVE_FILL } from '@/utils/statusColors';
import StatusDropdown from './StatusDropdown';

describe('StatusDropdown pill', () => {
  it('uses the library solid fill for the current status', () => {
    const onStatusChange = vi.fn();
    const { rerender } = render(
      <StatusDropdown currentStatus="archived" onStatusChange={onStatusChange} variant="pill" />
    );
    const trigger = screen.getByRole('combobox', { name: 'Change project status' });
    expect(trigger).toHaveClass('min-h-11', 'rounded-full');
    expect(trigger).not.toHaveClass('bg-current/10');
    expect(trigger.querySelector('span[aria-hidden="true"]')).toBeNull();

    for (const status of Object.keys(FILTER_STATUS_ACTIVE_FILL) as ProjectFilterStatus[]) {
      if (status === 'everything') continue;
      rerender(
        <StatusDropdown currentStatus={status} onStatusChange={onStatusChange} variant="pill" />
      );
      expect(trigger, status).toHaveClass(...FILTER_STATUS_ACTIVE_FILL[status].split(' '));
    }
  });
});
