import { act, fireEvent, render, renderHook, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  getDraftGeneration,
  readFormDraft,
  writeFormDraft,
  type DraftIdentity,
} from './formDraftStorage';
import { useRecoverableDraft } from './useRecoverableDraft';

const { authState } = vi.hoisted(() => ({
  authState: { user: { id: 'account-a' }, initialCheckComplete: true },
}));
vi.mock('@/hooks/useAuth', () => ({ useAuth: () => authState }));
vi.mock('@/lib/pocketbaseConfig', () => ({ POCKETBASE_URL: 'https://draft.example.test' }));
vi.mock('@/lib/notifications', () => ({ notify: vi.fn() }));

const identity: DraftIdentity = {
  backendUrl: 'https://draft.example.test',
  accountId: 'account-a',
  kind: 'project-new',
};
const baseline = { title: '' };
const validate = (value: unknown): value is { title: string } =>
  !!value && typeof value === 'object' && typeof (value as { title?: unknown }).title === 'string';
const onRestore = vi.fn();

const useDraft = (values: { title: string }, ownerAccountId = 'account-a') =>
  useRecoverableDraft({
    kind: 'project-new',
    ownerAccountId,
    baseline,
    values,
    validate,
    onRestore,
  });

beforeEach(() => {
  localStorage.clear();
  authState.user = { id: 'account-a' };
  onRestore.mockReset();
  vi.useRealTimers();
});

describe('useRecoverableDraft', () => {
  it('holds a stored draft until restore or discard and never overwrites it with defaults', async () => {
    const generation = getDraftGeneration(identity)!;
    writeFormDraft(identity, generation, { title: 'Saved text' });
    const { result } = renderHook(() => useDraft(baseline));

    expect(result.current.pending).toBe(true);
    expect(result.current.recoverable?.values.title).toBe('Saved text');
    expect(readFormDraft(identity, generation, validate).draft?.values.title).toBe('Saved text');
    act(() => result.current.restore());
    expect(onRestore).toHaveBeenCalledWith({ title: 'Saved text' });
    expect(result.current.pending).toBe(false);
  });

  it('does not let an untouched second tab erase another editor’s checkpoint', () => {
    vi.useFakeTimers();
    const generation = getDraftGeneration(identity)!;
    const first = renderHook(() => useDraft({ title: 'First tab text' }));
    act(() => vi.advanceTimersByTime(200));
    const second = renderHook(() => useDraft(baseline));

    act(() => vi.advanceTimersByTime(600));

    expect(readFormDraft(identity, generation, validate).draft?.values.title).toBe(
      'First tab text'
    );
    first.unmount();
    second.unmount();
  });

  it('does not write an account A form into account B after auth changes', () => {
    const { result, rerender } = renderHook(({ values }) => useDraft(values), {
      initialProps: { values: { title: 'Private A text' } },
    });
    authState.user = { id: 'account-b' };
    rerender({ values: { title: 'Private A text' } });
    expect(result.current.pending).toBe(true);
    const bIdentity = { ...identity, accountId: 'account-b' };
    const bGeneration = getDraftGeneration(bIdentity)!;
    expect(readFormDraft(bIdentity, bGeneration, validate).draft).toBeNull();
  });
});

it('restores interrupted progress notes only on their target and starts fresh after save', async () => {
  const { default: ProgressNoteForm } = await import('@/components/projects/ProgressNoteForm');
  const composer = (id: string) => (
    <ProgressNoteForm
      target={{ kind: 'diamond-project', id }}
      variant="composer"
      onSubmit={async () => true}
    />
  );
  const input = () => screen.getByRole('textbox', { name: 'Add a progress note' });
  const first = render(composer('kit-a'));
  fireEvent.change(input(), { target: { value: 'Halfway through the sky' } });
  first.unmount();
  const other = render(composer('kit-b'));
  expect(input()).toHaveValue('');
  expect(screen.queryByRole('button', { name: 'Restore draft' })).toBeNull();
  other.unmount();
  const reopened = render(composer('kit-a'));
  fireEvent.click(screen.getByRole('button', { name: 'Restore draft' }));
  expect(input()).toHaveValue('Halfway through the sky');
  await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Save' })));
  expect(input()).toHaveValue('');
  fireEvent.change(input(), { target: { value: 'Next section' } });
  reopened.unmount();
  render(composer('kit-a'));
  fireEvent.click(screen.getByRole('button', { name: 'Restore draft' }));
  expect(input()).toHaveValue('Next section');
});

it('holds automatic reloads until the last unfinished form is closed', async () => {
  const { requestAutomaticReload } = await import('@/utils/pwa/automaticReload');
  vi.useFakeTimers();
  const first = renderHook(() => useDraft({ title: 'First change' }));
  const second = renderHook(() => useDraft({ title: 'Second change' }));
  let reloads = 0;
  const reload = () => {
    reloads++;
  };
  requestAutomaticReload(reload);
  requestAutomaticReload(reload);
  first.unmount();
  act(() => vi.runOnlyPendingTimers());
  expect(reloads).toBe(0);
  second.unmount();
  act(() => vi.runOnlyPendingTimers());
  expect(reloads).toBe(1);
  vi.useRealTimers();
});

it('does not resurrect a note saved from another composer for the same kit', async () => {
  const { default: ProgressNoteForm } = await import('@/components/projects/ProgressNoteForm');
  const composer = (
    <ProgressNoteForm
      target={{ kind: 'diamond-project', id: 'kit-a' }}
      variant="composer"
      onSubmit={async () => true}
    />
  );
  const first = render(composer);
  fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Halfway' } });
  const second = render(composer);
  fireEvent.click(screen.getByRole('button', { name: 'Restore draft' }));
  fireEvent.change(screen.getAllByRole('textbox')[1], { target: { value: 'Finished' } });
  await act(async () => {
    fireEvent.click(screen.getAllByRole('button', { name: 'Save' })[1]);
  });
  second.unmount();
  first.unmount();
  render(composer);
  expect(screen.queryByRole('button', { name: 'Restore draft' })).toBeNull();
});

it('starts clean after saving a progress note across midnight', async () => {
  const { default: ProgressNoteForm } = await import('@/components/projects/ProgressNoteForm');
  vi.useFakeTimers({ toFake: ['Date'] });
  try {
    vi.setSystemTime(new Date('2026-01-01T15:00:00Z'));
    const composer = (
      <ProgressNoteForm
        target={{ kind: 'coloring-page', id: 'page-a' }}
        variant="coloring-composer"
        onSubmit={async () => true}
      />
    );
    const view = render(composer);
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Finished' } });
    vi.setSystemTime(new Date('2026-01-02T15:00:00Z'));
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    });
    view.unmount();
    render(composer);
    expect(screen.queryByRole('button', { name: 'Restore draft' })).toBeNull();
  } finally {
    vi.useRealTimers();
  }
});
