import { act, renderHook } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { useNavigateToProject } from '../useNavigateToProject';

describe('useNavigateToProject from the new kit form', () => {
  afterEach(() => vi.unstubAllGlobals());

  // A release can remove the kit page's old file. Only an offline copy still has it.
  it.each([
    { copy: 'without an offline copy', controller: null, reloads: ['/projects/kit-1'], route: '/' },
    { copy: 'with an offline copy', controller: {}, reloads: [], route: '/projects/kit-1' },
  ])('opens the kit $copy', ({ controller, reloads, route }) => {
    // jsdom has no service worker and cannot load pages.
    const loaded: string[] = [];
    vi.stubGlobal('navigator', { serviceWorker: { controller } });
    vi.stubGlobal('location', {
      pathname: '/projects/new',
      href: '',
      replace: (url: string) => loaded.push(url),
    });
    let router: ReturnType<typeof createMemoryRouter>;
    const { result, unmount } = renderHook(() => useNavigateToProject(), {
      wrapper: ({ children }) => {
        router ??= createMemoryRouter([{ path: '*', element: children }]);
        return <RouterProvider router={router} />;
      },
    });

    act(() => {
      result.current('kit-1', { replace: true });
    });

    expect(loaded).toStrictEqual(reloads);
    expect(router!.state.location.pathname).toBe(route);
    unmount();
  });
});
