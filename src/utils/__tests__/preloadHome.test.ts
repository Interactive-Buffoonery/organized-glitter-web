import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const listedLinks = () =>
  [...document.head.querySelectorAll('link')].map(link => [
    link.rel,
    link.getAttribute('href'),
    link.fetchPriority,
  ]);

describe('preloadHome', () => {
  const fetchFile = vi.fn();

  beforeEach(() => {
    vi.resetModules();
    fetchFile.mockReset().mockRejectedValue(new TypeError('Failed to fetch'));
    vi.stubGlobal('fetch', fetchFile);
    document.head.innerHTML =
      '<script id="app-bootstrap-resources" type="application/json">{"home":["/assets/Overview-a.js","/assets/Section-b.css"]}</script>';
  });

  afterEach(() => {
    document.head.innerHTML = '';
    vi.unstubAllGlobals();
  });

  it("downloads Home's listed files once, at low priority", async () => {
    const { preloadHome } = await import('../preloadHome');

    preloadHome();
    preloadHome();

    expect(listedLinks()).toEqual([['modulepreload', '/assets/Overview-a.js', 'low']]);
    expect(fetchFile.mock.calls).toEqual([['/assets/Section-b.css', { priority: 'low' }]]);
  });

  it('downloads nothing when the visitor is saving data', async () => {
    vi.stubGlobal('navigator', { connection: { saveData: true } });
    const { preloadHome } = await import('../preloadHome');

    preloadHome();

    expect(listedLinks()).toEqual([]);
    expect(fetchFile).not.toHaveBeenCalled();
  });
});
