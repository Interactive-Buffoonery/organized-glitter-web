import { StrictMode } from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  captureSessionDrafts,
  clearSessionDrafts,
  hasSessionDraft,
  registerSessionDraft,
  takeSessionDraft,
} from '@/services/auth/sessionRecovery';

import ProjectNotes from '../form/ProjectNotes';

vi.mock('@/components/notes/RichTextEditor.lazy', () => ({
  default: ({
    value,
    onChange,
    disabled,
  }: {
    value: string;
    onChange: (value: string) => void;
    disabled?: boolean;
  }) => (
    <textarea
      aria-label="Project notes"
      value={value}
      disabled={disabled}
      onChange={event => onChange(event.target.value)}
    />
  ),
}));

afterEach(clearSessionDrafts);

describe('ProjectNotes rich text', () => {
  it('offers to add a note for whitespace notes', () => {
    render(<ProjectNotes notes={'  \n '} variant="pinned" />);
    expect(screen.getByRole('button', { name: 'Add note' })).toBeInTheDocument();
  });

  it('shows older kit notes as text without loading embedded media or scripts', () => {
    render(
      <ProjectNotes
        notes={'<p>Blue &amp; gold<br>Use 310</p><img src="/tracking"><script>hidden()</script>'}
        variant="pinned"
      />
    );
    expect(screen.getByText('Blue & gold Use 310')).toBeVisible();
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
  });

  it('keeps the older note readable while read-only during save', async () => {
    const notes = '<p>Original <strong>project details</strong></p>';
    const user = userEvent.setup();
    const { rerender } = render(<ProjectNotes notes={notes} variant="pinned" />);
    await user.click(screen.getByRole('button', { name: 'Edit notes' }));
    expect(screen.getByRole('textbox', { name: 'Project notes' })).toHaveValue(notes);
    rerender(<ProjectNotes notes={notes} variant="pinned" readOnly />);
    expect(screen.getByText('Original project details')).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Edit notes' })).not.toBeInTheDocument();
  });

  it('restores and re-registers unsaved notes for the same account under StrictMode', () => {
    const key = 'project-notes:one';
    const unregister = registerSessionDraft(key, 'account-a', () => 'Unsent **note**');
    captureSessionDrafts('account-a', 'token-a');
    unregister();

    render(
      <StrictMode>
        <ProjectNotes notes="Saved note" sessionDraftKey={key} accountId="account-a" />
      </StrictMode>
    );

    expect(screen.getByRole('textbox', { name: 'Project notes' })).toHaveValue('Unsent **note**');
    expect(hasSessionDraft(key, 'account-a')).toBe(false);
    captureSessionDrafts('account-a', 'token-b');
    expect(takeSessionDraft(key, 'account-a')).toBe('Unsent **note**');
  });

  it('does not restore another account’s unsaved notes', () => {
    const key = 'project-notes:one';
    const unregister = registerSessionDraft(key, 'account-a', () => 'Private note');
    captureSessionDrafts('account-a', 'token-a');
    unregister();

    render(<ProjectNotes notes="Saved note" sessionDraftKey={key} accountId="account-b" />);

    expect(screen.queryByRole('textbox', { name: 'Project notes' })).not.toBeInTheDocument();
    expect(screen.getByText('Saved note')).toBeInTheDocument();
    expect(hasSessionDraft(key, 'account-a')).toBe(false);
  });

  it('opens unsent notes when the account arrives after mount', () => {
    const key = 'project-notes:late-account';
    const unregister = registerSessionDraft(key, 'account-a', () => 'Unsent after login');
    captureSessionDrafts('account-a', 'late-account-token');
    unregister();

    const { rerender } = render(<ProjectNotes notes="Saved note" sessionDraftKey={key} />);
    rerender(<ProjectNotes notes="Saved note" sessionDraftKey={key} accountId="account-a" />);

    expect(screen.getByRole('textbox', { name: 'Project notes' })).toHaveValue(
      'Unsent after login'
    );
    expect(hasSessionDraft(key, 'account-a')).toBe(false);
  });

  it.each(['<p>Saved kit details</p>', '<a href="https://example.test">Saved kit details</a>'])(
    'keeps the original HTML available in the editor for %s',
    async notes => {
      const user = userEvent.setup();
      const onSave = vi.fn();
      render(<ProjectNotes notes={notes} onSave={onSave} variant="inline" />);
      expect(screen.getByText('Saved kit details')).toBeVisible();
      await user.click(screen.getByRole('button', { name: 'Edit notes' }));
      expect(screen.getByRole('textbox', { name: 'Project notes' })).toHaveValue(notes);
      await user.click(screen.getByRole('button', { name: 'Cancel' }));
      expect(onSave).not.toHaveBeenCalled();
    }
  );
});
