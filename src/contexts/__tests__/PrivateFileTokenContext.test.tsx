import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import { PrivateFileImage } from '@/components/image/PrivateFileImage';
import { PrivateFileTokenProvider } from '@/contexts/PrivateFileTokenContext';

const mocks = vi.hoisted(() => ({
  userId: 'owner',
  record: { id: 'owner' } as { id: string } | null,
  getToken: vi.fn<() => Promise<string>>(),
}));

vi.mock('@/hooks/useAuth', () => ({
  useAuth: () => ({ user: mocks.userId ? { id: mocks.userId } : null }),
}));

vi.mock('@/lib/pocketbase', () => ({
  pb: {
    baseUrl: 'https://pb.example',
    files: { getToken: mocks.getToken },
    authStore: {
      get record() {
        return mocks.record;
      },
    },
  },
}));

const fileUrl = 'https://pb.example/api/files/projects/project-1/photo.jpg?thumb=160x160';

function renderImage() {
  return render(
    <PrivateFileTokenProvider>
      <PrivateFileImage src={fileUrl} alt="Private photo" />
    </PrivateFileTokenProvider>
  );
}

describe('private file URLs', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    mocks.userId = 'owner';
    mocks.record = { id: 'owner' };
    mocks.getToken.mockReset();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    Reflect.deleteProperty(HTMLImageElement.prototype, 'decode');
  });

  it('never shows an old account token after an account switch', async () => {
    const { promise, resolve: resolveOldToken } = Promise.withResolvers<string>();
    mocks.getToken.mockReturnValueOnce(promise).mockResolvedValueOnce('new-account-token');

    const view = renderImage();
    mocks.userId = 'second-account';
    mocks.record = { id: 'second-account' };
    view.rerender(
      <PrivateFileTokenProvider>
        <PrivateFileImage src={fileUrl} alt="Private photo" />
      </PrivateFileTokenProvider>
    );

    await act(async () => {
      resolveOldToken('old-account-token');
    });
    await act(async () => {});
    expect(screen.getByRole('img', { name: 'Private photo' }).getAttribute('src')).toBe(
      `${fileUrl}&token=new-account-token`
    );
  });

  it('refreshes one failed token for concurrent images and stops after a second failure', async () => {
    mocks.getToken
      .mockResolvedValueOnce('revoked-token')
      .mockResolvedValueOnce('replacement-token');
    render(
      <PrivateFileTokenProvider>
        <PrivateFileImage src={fileUrl} alt="First photo" />
        <PrivateFileImage src={fileUrl} alt="Second photo" />
      </PrivateFileTokenProvider>
    );
    await act(async () => {});

    fireEvent.error(screen.getByRole('img', { name: 'First photo' }));
    fireEvent.error(screen.getByRole('img', { name: 'Second photo' }));
    await act(async () => {});

    expect(mocks.getToken).toHaveBeenCalledTimes(2);
    expect(screen.getByRole('img', { name: 'First photo' })).toHaveAttribute(
      'src',
      `${fileUrl}&token=replacement-token`
    );
    fireEvent.error(screen.getByRole('img', { name: 'First photo' }));
    await act(async () => {});
    expect(mocks.getToken).toHaveBeenCalledTimes(2);
  });

  it('uses a replacement from a pending scheduled refresh without fetching again', async () => {
    const { promise, resolve: resolvePending } = Promise.withResolvers<string>();
    const onError = vi.fn();
    mocks.getToken
      .mockResolvedValueOnce('revoked-token')
      .mockReturnValueOnce(promise)
      .mockRejectedValueOnce(new Error('unnecessary refresh failed'));
    render(
      <PrivateFileTokenProvider>
        <PrivateFileImage src={fileUrl} alt="Private photo" onError={onError} />
      </PrivateFileTokenProvider>
    );
    await act(async () => {});
    await act(async () => vi.advanceTimersByTimeAsync(90_000));
    fireEvent.error(screen.getByRole('img', { name: 'Private photo' }));

    await act(async () => resolvePending('replacement-token'));
    expect(mocks.getToken).toHaveBeenCalledTimes(2);
    expect(onError).not.toHaveBeenCalled();
    expect(screen.getByRole('img', { name: 'Private photo' })).toHaveAttribute(
      'src',
      `${fileUrl}&token=replacement-token`
    );
  });

  it.each([
    {
      loads: 'load',
      device: 'a sharp screen',
      pixelRatio: 3,
      shown: '',
      larger: ['960x1200f', null],
    },
    {
      loads: 'load',
      device: 'a small screen',
      pixelRatio: 1,
      shown: 'thumb=480x600f&',
      larger: [],
    },
    {
      loads: 'fail',
      device: 'a sharp screen',
      pixelRatio: 3,
      shown: 'thumb=480x600f&',
      larger: ['960x1200f'],
    },
  ])(
    'fits the photo to $device when larger copies $loads, and shows it at once on return',
    async ({ loads, pixelRatio, shown, larger }) => {
      const requested: (string | null)[] = [];
      const original = 'https://pb.example/api/files/projects/project-1/photo.jpg';
      const widths: Record<string, number> = { '480x600f': 450, '960x1200f': 900 };
      // jsdom has no layout, scrolling or image decoding, so those browser APIs are stand-ins.
      const photo = vi.spyOn(HTMLImageElement.prototype, 'naturalWidth', 'get');
      photo.mockImplementation(function (this: HTMLImageElement) {
        return widths[new URL(this.src).searchParams.get('thumb') ?? ''] ?? 1536;
      });
      vi.spyOn(HTMLImageElement.prototype, 'naturalHeight', 'get').mockReturnValue(4000);
      vi.spyOn(HTMLImageElement.prototype, 'clientWidth', 'get').mockReturnValue(400);
      vi.spyOn(HTMLImageElement.prototype, 'complete', 'get').mockReturnValue(true);
      HTMLImageElement.prototype.decode = function () {
        requested.push(new URL(this.src).searchParams.get('thumb'));
        return loads === 'load' ? Promise.resolve() : Promise.reject(new Error('offline'));
      };
      vi.stubGlobal('devicePixelRatio', pixelRatio);
      vi.stubGlobal(
        'IntersectionObserver',
        class {
          constructor(private report: (entries: { isIntersecting: boolean }[]) => void) {}
          observe = () => this.report([{ isIntersecting: true }]);
          disconnect = () => {};
        }
      );
      mocks.getToken.mockResolvedValueOnce('token').mockResolvedValue('newer-token');
      const onLoad = vi.fn();
      const onError = vi.fn();
      const visit = (key: string) => (
        <PrivateFileTokenProvider>
          <PrivateFileImage
            key={key}
            src={`${original}?thumb=480x600f`}
            alt="Private photo"
            style={{ objectFit: 'cover' }}
            onLoad={onLoad}
            onError={onError}
          />
        </PrivateFileTokenProvider>
      );
      const view = render(visit('first'));
      await act(async () => {});
      const image = screen.getByRole('img', { name: 'Private photo' });
      expect(image).toHaveAttribute('src', `${original}?thumb=480x600f&token=token`);

      fireEvent.load(image);
      await act(async () => {});
      if (larger.length > 1) fireEvent.load(image); // A browser fires this for the swapped file.

      expect(image).toHaveAttribute('src', `${original}?${shown}token=token`);
      expect(requested).toEqual(larger);
      expect(onLoad).toHaveBeenCalledTimes(1);

      await act(async () => vi.advanceTimersByTimeAsync(90_000));
      requested.length = 0;
      view.rerender(visit('return'));
      const returned = screen.getByRole('img', { name: 'Private photo' });
      expect(returned).toHaveAttribute('src', `${original}?${shown}token=token`);
      fireEvent.load(returned);
      await act(async () => {});
      expect(requested).toEqual(loads === 'load' ? [] : larger);
      expect(onLoad).toHaveBeenCalledTimes(2);
      expect(onError).not.toHaveBeenCalled();
    }
  );

  it('reuses the loaded address after a remount and waits for a token if it is refused', async () => {
    mocks.getToken
      .mockResolvedValueOnce('first-token')
      .mockResolvedValueOnce('second-token')
      .mockRejectedValue(new Error('token service down'));
    const onError = vi.fn();
    const photo = (key: string) => (
      <PrivateFileTokenProvider>
        <PrivateFileImage key={key} src={fileUrl} alt="Private photo" onError={onError} />
      </PrivateFileTokenProvider>
    );
    const image = () => screen.getByRole('img', { name: 'Private photo' });
    const view = render(photo('first visit'));
    await act(async () => {});
    fireEvent.load(image());

    await act(async () => vi.advanceTimersByTimeAsync(90_000));
    view.rerender(photo('second visit'));
    expect(image()).toHaveAttribute('src', `${fileUrl}&token=first-token`);

    // The next refresh fails, so no token is ready when the browser refuses the address.
    await act(async () => vi.advanceTimersByTimeAsync(90_000));
    view.rerender(photo('third visit'));
    expect(image()).toHaveAttribute('src', `${fileUrl}&token=first-token`);
    fireEvent.error(image());
    expect(image()).not.toHaveAttribute('src');
    expect(onError).not.toHaveBeenCalled();

    mocks.getToken.mockResolvedValueOnce('third-token').mockResolvedValueOnce('fourth-token');
    await act(async () => vi.advanceTimersByTimeAsync(10_000));
    expect(image()).toHaveAttribute('src', `${fileUrl}&token=third-token`);

    // The usual single retry is still available, and a missing photo still reports once.
    fireEvent.error(image());
    await act(async () => {});
    expect(image()).toHaveAttribute('src', `${fileUrl}&token=fourth-token`);
    expect(onError).not.toHaveBeenCalled();
    fireEvent.error(image());
    expect(onError).toHaveBeenCalledTimes(1);

    view.rerender(photo('fourth visit'));
    expect(image()).toHaveAttribute('src', `${fileUrl}&token=fourth-token`);
  });

  it('forgets loaded addresses when the account changes', async () => {
    mocks.getToken
      .mockResolvedValueOnce('owner-token')
      .mockResolvedValueOnce('second-account-token')
      .mockResolvedValueOnce('owner-new-token');
    const visit = async (userId: string) => {
      mocks.userId = userId;
      mocks.record = { id: userId };
      view.rerender(
        <PrivateFileTokenProvider>
          <PrivateFileImage key={userId} src={fileUrl} alt="Private photo" />
        </PrivateFileTokenProvider>
      );
      const firstSrc = screen.getByRole('img', { name: 'Private photo' }).getAttribute('src');
      await act(async () => {});
      return firstSrc;
    };
    const view = renderImage();
    await act(async () => {});
    fireEvent.load(screen.getByRole('img', { name: 'Private photo' }));

    expect(await visit('second-account')).toBeNull();
    expect(await visit('owner')).toBeNull();
    expect(screen.getByRole('img', { name: 'Private photo' })).toHaveAttribute(
      'src',
      `${fileUrl}&token=owner-new-token`
    );
  });
});
