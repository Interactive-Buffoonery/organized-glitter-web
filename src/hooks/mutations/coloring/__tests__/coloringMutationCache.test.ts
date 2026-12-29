import { QueryClient, QueryObserver } from '@tanstack/react-query';
import { describe, expect, it, vi } from 'vitest';

import { getColoringPageCommandEffects } from '@/features/coloring-progress/coloringProgressCommands';
import { queryKeys } from '@/hooks/queries/queryKeys';
import type { ColoringBookDTO, ColoringPageDTO } from '@/services/pocketbase/coloring.service';
import { DEFAULT_RANDOMIZER_ELIGIBILITY } from '@/types/randomizer';

import {
  beginColoringPageMutation,
  cacheUpdatedColoringBook,
  cacheUpdatedColoringPage,
  clearDeletedColoringBook,
  refreshColoringBookAfterFormSave,
  restoreColoringPage,
} from '../coloringMutationCache';

const makeClient = () =>
  new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });

const page = {
  id: 'page-1',
  bookId: 'book-1',
  status: 'not_started',
  mediumIds: [],
  photos: [],
} as ColoringPageDTO;

describe('coloring mutation cache', () => {
  it('refreshes coloring randomizer targets after a book save', async () => {
    const client = makeClient();
    const key = queryKeys.randomizerTargets.list(
      'example-user',
      'coloring-book',
      DEFAULT_RANDOMIZER_ELIGIBILITY
    );
    client.setQueryData(key, []);

    await refreshColoringBookAfterFormSave(client, 'update');

    expect(client.getQueryState(key)?.isInvalidated).toBe(true);
  });

  it('keeps a saved book when a read from before the save finishes late', async () => {
    const client = makeClient();
    const queryKey = queryKeys.coloring.books.detail('book-1');
    const book = { id: 'book-1', revision: 1, tags: [] } as unknown as ColoringBookDTO;
    const saved = { ...book, revision: 2 };
    client.setQueryData(queryKey, book);
    let finishRead = (_book: ColoringBookDTO) => {};
    const read = client
      .fetchQuery({
        queryKey,
        queryFn: () => new Promise<ColoringBookDTO>(resolve => (finishRead = resolve)),
        staleTime: 0,
      })
      .catch(() => undefined);

    cacheUpdatedColoringBook(client, { book: saved });
    finishRead(book);
    await read;

    expect(client.getQueryData(queryKey)).toEqual(saved);
  });

  it('keeps a newer cached book when an older save finishes late', () => {
    const client = makeClient();
    const queryKey = queryKeys.coloring.books.detail('book-1');
    const newer = { id: 'book-1', revision: 3, tags: [] } as unknown as ColoringBookDTO;
    client.setQueryData(queryKey, newer);

    cacheUpdatedColoringBook(client, { book: { ...newer, revision: 2 } });

    expect(client.getQueryData(queryKey)).toEqual(newer);
  });

  it('updates the saved book in cached Library lists before they refresh', () => {
    const client = makeClient();
    const lists = queryKeys.coloring.books.lists();
    const book = {
      id: 'book-1',
      title: 'Old title',
      revision: 1,
      tags: [{ id: 'tag-1' }],
      activity: { date: '2026-01-01' },
    } as unknown as ColoringBookDTO;
    const other = { ...book, id: 'book-2' };
    const activity = new Map([['book-1', { date: '2026-01-01' }]]);
    client.setQueryData([...lists, 'table'], { items: [book, other], totalItems: 2 });
    client.setQueryData([...lists, 'activity'], activity);

    const saved = { id: 'book-1', title: 'New title', revision: 2, tags: [] };
    cacheUpdatedColoringBook(client, { book: saved as unknown as ColoringBookDTO });

    expect(client.getQueryData([...lists, 'table'])).toEqual({
      items: [{ ...book, ...saved }, other],
      totalItems: 2,
    });
    expect(client.getQueryData([...lists, 'activity'])).toBe(activity);

    const unsure = { ...saved, title: 'Newest title', revision: 3 } as unknown as ColoringBookDTO;
    cacheUpdatedColoringBook(client, { book: unsure, tagsUnconfirmed: true });
    cacheUpdatedColoringBook(client, { book: { ...unsure, title: 'Late', revision: 1 } });

    expect(client.getQueryData([...lists, 'table'])).toMatchObject({
      items: [{ title: 'Newest title', revision: 2 }, other],
    });
  });

  it('restores the prior page after an optimistic update fails', async () => {
    const client = makeClient();
    const key = queryKeys.coloring.pages.detail(page.id);
    client.setQueryData(key, page);

    const previous = await beginColoringPageMutation(
      client,
      page.id,
      { status: 'completed' },
      getColoringPageCommandEffects({ type: 'set-status', status: 'completed' })
    );
    expect(client.getQueryData<ColoringPageDTO>(key)?.status).toBe('completed');

    restoreColoringPage(client, page.id, previous);
    expect(client.getQueryData(key)).toEqual(page);
  });

  it('refreshes book progress only for page commands that affect it', async () => {
    const client = makeClient();
    const invalidate = vi.spyOn(client, 'invalidateQueries');
    cacheUpdatedColoringPage(
      client,
      page,
      getColoringPageCommandEffects({ type: 'set-status', status: 'completed' })
    );
    await vi.waitFor(() =>
      expect(invalidate).toHaveBeenCalledWith({
        queryKey: queryKeys.coloring.books.detail(page.bookId),
      })
    );
    expect(invalidate).toHaveBeenCalledWith({ queryKey: queryKeys.coloring.books.lists() });

    invalidate.mockClear();
    cacheUpdatedColoringPage(
      client,
      page,
      getColoringPageCommandEffects({ type: 'set-mediums', mediumIds: [] })
    );
    await vi.waitFor(() =>
      expect(invalidate).toHaveBeenCalledWith({ queryKey: queryKeys.coloring.pages.all })
    );
    expect(invalidate).not.toHaveBeenCalledWith({
      queryKey: queryKeys.coloring.books.detail(page.bookId),
    });
    expect(invalidate).not.toHaveBeenCalledWith({ queryKey: queryKeys.coloring.books.lists() });
  });

  it('clears the deleted book pages and photo maps without touching other books', async () => {
    const client = makeClient();
    const invalidate = vi.spyOn(client, 'invalidateQueries');
    const detailKey = queryKeys.coloring.pages.detail(page.id);
    const pagesKey = queryKeys.coloring.pages.book('book-1');
    const photosKey = queryKeys.coloring.pages.bookPhotos('book-1', 'user-1');
    const otherPhotosKey = queryKeys.coloring.pages.bookPhotos('book-2', 'user-1');
    client.setQueryData(detailKey, page);
    client.setQueryData(pagesKey, [page]);
    client.setQueryData(photosKey, { [page.id]: 'photo.jpg' });
    client.setQueryData(otherPhotosKey, { 'page-2': 'other.jpg' });
    const unsubscribe = new QueryObserver(client, {
      queryKey: photosKey,
      queryFn: () => ({}),
    }).subscribe(() => undefined);

    await clearDeletedColoringBook(client, 'book-1');
    await vi.waitFor(() =>
      expect(invalidate).toHaveBeenCalledWith({ queryKey: queryKeys.notesFeed.all })
    );

    expect(client.getQueryData(detailKey)).toBeUndefined();
    expect(client.getQueryData(pagesKey)).toBeUndefined();
    expect(client.getQueryData(photosKey)).toEqual({});
    expect(client.getQueryData(otherPhotosKey)).toEqual({ 'page-2': 'other.jpg' });
    unsubscribe();
  });
});
