import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useProgressNoteForm } from '../useProgressNoteForm';

const { compressImageMock, submitMock, successMock } = vi.hoisted(() => ({
  compressImageMock: vi.fn(),
  submitMock: vi.fn(),
  successMock: vi.fn(),
}));

vi.mock('../useProgressImageCompression', () => ({
  useProgressImageCompression: () => ({
    compressImage: compressImageMock,
    isCompressing: false,
    compressionProgress: null,
    resetCompressionState: vi.fn(),
  }),
}));

vi.mock('@/hooks/useUserTimezone', () => ({
  useUserTimezone: () => 'America/New_York',
}));

vi.mock('@/utils/date/timezoneUtils', () => ({
  getCurrentDateInUserTimezone: () => '2026-04-24',
}));

describe('useProgressNoteForm image cropping state', () => {
  beforeEach(() => {
    compressImageMock.mockReset();
    submitMock.mockReset().mockResolvedValue(true);
    successMock.mockReset();
  });

  it('validates and normalizes selected photos before compression', async () => {
    const { result } = renderHook(() =>
      useProgressNoteForm({ onSubmit: submitMock, onSuccess: successMock })
    );
    const select = (file: File) =>
      ({ target: { files: [file] } }) as unknown as React.ChangeEvent<HTMLInputElement>;
    const oversized = new File(['photo'], 'large.jpg', { type: 'image/jpeg' });
    Object.defineProperty(oversized, 'size', { value: 50 * 1024 * 1024 + 1 });
    await act(async () => {
      await result.current.handleImageChange(select(new File(['text'], 'notes.txt')));
      await result.current.handleImageChange(select(oversized));
    });
    expect(compressImageMock).not.toHaveBeenCalled();

    compressImageMock.mockImplementation(async file => file);
    await act(async () => {
      await result.current.handleImageChange(select(new File(['photo'], 'my photo.jpg')));
    });
    expect(compressImageMock).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'my-photo.jpg', type: 'image/jpeg' })
    );
  });

  it('keeps the date, caption, and photo when the parent reports a failed save', async () => {
    const photo = new File(['photo'], 'progress.jpg', { type: 'image/jpeg' });
    submitMock.mockResolvedValue(false);
    const { result } = renderHook(() =>
      useProgressNoteForm({ onSubmit: submitMock, onSuccess: successMock })
    );

    act(() => {
      result.current.handleDateChange('2026-04-20');
      result.current.handleContentChange('Still in progress');
      result.current.handleUseOriginalImage(photo);
    });
    await act(async () => {
      await result.current.handleSubmit({ preventDefault: vi.fn() } as unknown as React.FormEvent);
    });

    expect(result.current.date).toBe('2026-04-20');
    expect(result.current.content).toBe('Still in progress');
    expect(result.current.imageFile).toBe(photo);
    expect(result.current.errors.form).toBeTruthy();
    expect(result.current.isFormDisabled).toBe(false);
    expect(successMock).not.toHaveBeenCalled();
  });

  it.each([
    { name: 'an unchanged retry', saved: false, change: {}, sameId: true },
    {
      name: 'a changed caption',
      saved: false,
      change: { content: 'Sky and trees' },
      sameId: false,
    },
    { name: 'a changed date', saved: false, change: { date: '2026-04-20' }, sameId: false },
    {
      name: 'a changed photo',
      saved: false,
      change: { photo: new File(['photo'], 'progress.jpg', { type: 'image/jpeg' }) },
      sameId: false,
    },
    { name: 'an identical note after a save', saved: true, change: {}, sameId: false },
  ])('reuses the submission id only for an unchanged retry: $name', async row => {
    const change: { content?: string; date?: string; photo?: File } = row.change;
    submitMock.mockResolvedValue(row.saved);
    const { result } = renderHook(() => useProgressNoteForm({ onSubmit: submitMock }));
    const enter = (content: string, photo: File) =>
      act(() => {
        result.current.handleContentChange(content);
        result.current.handleDateChange(change.date ?? '2026-04-24');
        result.current.handleUseOriginalImage(photo);
      });
    const submit = () =>
      act(() =>
        result.current.handleSubmit({ preventDefault: vi.fn() } as unknown as React.FormEvent)
      );
    const photo = new File(['photo'], 'progress.jpg', { type: 'image/jpeg' });

    act(() => {
      result.current.handleContentChange('Sky');
      result.current.handleUseOriginalImage(photo);
    });
    await submit();
    enter(change.content ?? 'Sky', change.photo ?? photo);
    await submit();

    const [first, second] = submitMock.mock.calls.map(([note]) => note.submissionId);
    expect(first).toMatch(/^[a-z0-9]{15}$/);
    expect(second).toMatch(/^[a-z0-9]{15}$/);
    expect(second === first).toBe(row.sameId);
  });

  it('starts and resets on a provided day instead of today', async () => {
    const { result } = renderHook(() =>
      useProgressNoteForm({
        onSubmit: submitMock,
        onSuccess: successMock,
        initialDate: '2026-04-19',
      })
    );
    expect(result.current.date).toBe('2026-04-19');
    act(() => result.current.handleDateChange('2026-04-20'));
    act(() => result.current.resetForm());
    expect(result.current.date).toBe('2026-04-19');
  });
});
