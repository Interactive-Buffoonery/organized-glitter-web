import type { ChangeEvent } from 'react';
import { act, renderHook } from '@testing-library/react';
import { it, expect, vi } from 'vitest';
import { toast } from 'sonner';
import { useImageUpload } from '../useImageUpload';

// Force the browser codec to reject an undecodable replacement.
vi.mock('browser-image-compression', () => ({
  default: async () => {
    throw new Error('decode failed');
  },
}));

it('keeps the accepted cover without promising a fallback for a rejected replacement', async () => {
  // jsdom lacks blob preview URLs.
  vi.stubGlobal(
    'URL',
    class extends URL {
      static createObjectURL(file: File) {
        return 'blob:' + file.name;
      }
      static revokeObjectURL() {}
    }
  );
  try {
    const { result } = renderHook(() => useImageUpload('project-images'));
    const select = (file: File) =>
      result.current.handleImageChange({
        target: { files: [file], value: '' },
      } as unknown as ChangeEvent<HTMLInputElement>);
    const first = new File(['photo'], 'first.jpg', { type: 'image/jpeg' });
    const failed = new File([new Uint8Array(6 * 1024 * 1024 + 1)], 'failed.jpg', {
      type: 'image/jpeg',
    });
    await act(async () => {
      await select(first);
    });
    await act(async () => {
      expect(await select(failed)).toBeNull();
    });
    expect.soft(result.current.preview).toBe('blob:first.jpg');
    expect.soft(result.current.processedFile?.name).toBe('first.jpg');
    expect(toast.getToasts().map(item => item.description)).not.toContain(
      'Unable to optimize image. Using original file.'
    );
  } finally {
    vi.unstubAllGlobals();
  }
});
