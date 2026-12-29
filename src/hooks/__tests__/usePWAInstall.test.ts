import { act, it, expect, renderHookWithProviders } from '@/test-utils';
import { usePWAInstall } from '../usePWAInstall';

it('reports that a dismissed install prompt cannot be shown again', async () => {
  const { result } = renderHookWithProviders(usePWAInstall);
  // jsdom has no native install event.
  const event = Object.assign(new Event('beforeinstallprompt'), {
    prompt: async () => {},
    userChoice: Promise.resolve({ outcome: 'dismissed' }),
  });
  act(() => {
    window.dispatchEvent(event);
  });
  await act(async () => {
    await result.current.promptInstall();
  });
  expect(result.current.isInstallable).toBe(false);
});
