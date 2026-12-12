import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { ProjectStatus } from '@/types/project';
import { PROJECT_STATUS_DOT } from '@/utils/statusColors';
import StatusDropdown from './StatusDropdown';

describe('StatusDropdown pill', () => {
  it('shows the current library dot on a neutral trigger', () => {
    const onStatusChange = vi.fn();
    const { rerender } = render(
      <StatusDropdown currentStatus="archived" onStatusChange={onStatusChange} variant="pill" />
    );
    const trigger = screen.getByRole('combobox', { name: 'Change project status' });
    expect(trigger).toHaveClass('min-h-11', 'rounded-full');
    expect(trigger).toHaveClass('bg-card', 'text-foreground');

    for (const status of Object.keys(PROJECT_STATUS_DOT) as ProjectStatus[]) {
      rerender(
        <StatusDropdown currentStatus={status} onStatusChange={onStatusChange} variant="pill" />
      );
      expect(trigger.querySelector('span[aria-hidden="true"]'), status).toHaveClass(
        PROJECT_STATUS_DOT[status]
      );
    }
  });
});
