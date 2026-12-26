import { Suspense, useState } from 'react';
import { render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { lazyPanel } from '../lazyPanel';

const pending = () => [...document.head.querySelectorAll('link')];
const finish = (type: 'load' | 'error', link: Element) => link.dispatchEvent(new Event(type));

afterEach(() => {
  vi.unstubAllGlobals();
  document.head.replaceChildren();
});

it('stays silent when a file is missing, then opens without the placeholder once loaded', async () => {
  const config = document.createElement('script');
  config.type = 'application/json';
  config.id = 'app-bootstrap-resources';
  config.textContent = JSON.stringify({
    entry: '/assets/main-1.js',
    resources: ['/assets/vendor-1.js'],
    graphs: {
      '/assets/Panel-1.js': ['/assets/vendor-1.js', '/assets/form-1.js'],
      '/assets/form-1.js': ['/assets/main-1.js', '/assets/date-1.js'],
      '/assets/PanelOther-1.js': [],
    },
  });
  document.head.append(config);
  // Like a real import(), each call takes longer than a microtask, even for a loaded file.
  const load = vi.fn(async () => {
    await new Promise(resolve => setTimeout(resolve));
    return { default: () => <p>Panel</p> };
  });
  const Panel = lazyPanel('Panel', load);

  Panel.preload();
  await vi.waitFor(() =>
    expect(pending().map(link => link.getAttribute('href'))).toEqual([
      '/assets/Panel-1.js',
      '/assets/form-1.js',
      '/assets/date-1.js',
    ])
  );
  const [panel, form, date] = pending();
  finish('load', panel);
  finish('load', form);
  finish('error', date);
  await vi.waitFor(() => {
    Panel.preload();
    expect(pending().some(link => link !== panel && link !== form && link !== date)).toBe(true);
  });
  expect(load).not.toHaveBeenCalled();
  pending().forEach(link => finish('load', link));
  await vi.waitFor(() => expect(load).toHaveBeenCalledOnce());
  await load.mock.results[0].value;

  const placeholder = vi.fn(() => null);
  const Placeholder = placeholder;
  function Page() {
    const [open, setOpen] = useState(false);
    return (
      <>
        <button type="button" onClick={() => Panel.open(() => setOpen(true))}>
          Open
        </button>
        {open && (
          <Suspense fallback={<Placeholder />}>
            <Panel />
          </Suspense>
        )}
      </>
    );
  }
  render(<Page />);
  // Outside act(), which skips the wait for resolved promises that a browser does.
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', false);
  screen.getByRole('button').click();
  await screen.findByText('Panel');
  expect(placeholder).not.toHaveBeenCalled();
});
