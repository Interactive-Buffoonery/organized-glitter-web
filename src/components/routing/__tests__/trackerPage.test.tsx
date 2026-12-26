import { Suspense } from 'react';
import { act, render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';

import { trackerPage } from '../trackerPage';

const page = { default: () => <h1>Companies</h1> };

it('shows a preloaded page without the placeholder, which React would hold for 300 ms', async () => {
  const Page = trackerPage(async () => page);
  Page.preload();
  await act(async () => {});

  let placeholders = 0;
  const Placeholder = () => {
    placeholders += 1;
    return null;
  };
  render(
    <Suspense fallback={<Placeholder />}>
      <Page />
    </Suspense>
  );

  expect(screen.getByRole('heading', { name: 'Companies' })).toBeVisible();
  expect(placeholders).toBe(0);
});

it('asks for the page again after a failed preload', async () => {
  let attempts = 0;
  const Page = trackerPage(async () => {
    attempts += 1;
    if (attempts === 1) throw new Error('offline');
    return page;
  });
  Page.preload();
  await act(async () => {});

  await act(async () => {
    render(
      <Suspense fallback={null}>
        <Page />
      </Suspense>
    );
  });

  expect(screen.getByRole('heading', { name: 'Companies' })).toBeVisible();
});
