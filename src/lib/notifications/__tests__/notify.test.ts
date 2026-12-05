import { beforeEach, describe, expect, it, vi } from 'vitest';
import { toast } from 'sonner';
import { notifyStatusChanged } from '../notify';

vi.mock('sonner', () => ({
  toast: Object.assign(vi.fn(), { success: vi.fn(), warning: vi.fn(), error: vi.fn() }),
}));

describe('notifyStatusChanged', () => {
  beforeEach(() => vi.mocked(toast).mockClear());

  it('confirms the new status at the bottom with an Undo action', () => {
    const undo = vi.fn();
    notifyStatusChanged('On hold', undo);
    expect(toast).toHaveBeenCalledWith(
      'Status set to On hold',
      expect.objectContaining({
        position: 'bottom-center',
        action: { label: 'Undo', onClick: undo },
        closeButton: false,
      })
    );
  });
});
