import { act, renderHook } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { useImageUpload } from '../useImageUpload';

it('rejects a text file as a project cover', async ({ onTestFinished }) => {
  // jsdom cannot create a preview URL for a File if the type guard regresses.
  vi.stubGlobal(
    'URL',
    class extends URL {
      static createObjectURL() {
        return 'blob:preview';
      }
      static revokeObjectURL() {}
    }
  );
  onTestFinished(() => {
    vi.unstubAllGlobals();
  });
  const { result } = renderHook(() => useImageUpload('project-images'));
  const input = document.createElement('input');
  input.type = 'file';
  Object.defineProperty(input, 'files', { value: [new File(['text'], 'notes.txt')] });
  await act(async () => {
    expect(
      await result.current.handleImageChange({
        target: input,
      } as React.ChangeEvent<HTMLInputElement>)
    ).toBeNull();
  });
  expect(result.current.error).toMatch(/^Invalid file type "unknown"/);
});
