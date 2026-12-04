import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { MediumAddForm } from '../MediumAddForm';

const showUserReportDialog = vi.hoisted(() => vi.fn());
vi.mock('@/components/FeedbackDialogStore', () => ({ showUserReportDialog }));

describe('MediumAddForm', () => {
  it('opens the feedback dialog to ask for a missing medium type', async () => {
    render(<MediumAddForm fields="quick" isSaving={false} onSubmit={vi.fn()} />);

    await userEvent.click(screen.getByRole('button', { name: /ask for it/i }));

    expect(showUserReportDialog).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'Ask for a coloring medium type' })
    );
  });
});
