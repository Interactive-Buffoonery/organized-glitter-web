import { ClientResponseError } from 'pocketbase';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { pb } from '@/lib/pocketbase';
import { ArtistsService } from '../artists.service';
import { ErrorHandler } from '../base/ErrorHandler';
import { BookPublishersService } from '../bookPublishers.service';
import { BookIllustratorsService } from '../bookIllustrators.service';
import { CompaniesService } from '../companies.service';

const records = vi.hoisted(() => ({
  getOne: vi.fn(),
  getList: vi.fn(),
  getFirstListItem: vi.fn(),
  create: vi.fn(),
  update: vi.fn(),
  delete: vi.fn(),
}));

// Only replace network calls so the SDK builds filters and tracks real auth changes.
vi.mock('@/lib/pocketbase', async () => {
  const { default: PocketBase } = await import('pocketbase');
  return { pb: Object.assign(new PocketBase(), { collection: () => records }) };
});

function signIn() {
  const exp = Math.floor(Date.now() / 1000) + 600;
  pb.authStore.save(`test.${btoa(JSON.stringify({ exp }))}.test`, { id: 'user-123' });
}

beforeEach(() => {
  vi.resetAllMocks();
  signIn();
});

afterEach(() => pb.authStore.clear());

describe.each([
  { name: 'ArtistsService', service: ArtistsService, item: { id: 'a1', name: 'Monet' } },
  { name: 'CompaniesService', service: CompaniesService, item: { id: 'c1', name: 'DMC' } },
])('$name', ({ service, item }) => {
  it('lists records for the explicit user', async () => {
    records.getList.mockResolvedValue({ items: [item], totalItems: 1, totalPages: 1 });

    const result = await service.list('user-456');

    expect(records.getList).toHaveBeenCalledWith(
      1,
      500,
      expect.objectContaining({
        filter: 'user = "user-456"',
      })
    );
    expect(result.items).toStrictEqual([item]);
  });

  it('blocks creation after signing back in during duplicate lookup', async () => {
    records.getFirstListItem.mockRejectedValue({
      type: 'not_found',
      message: 'Not found',
      retryable: false,
    });
    const pending = service.create({ name: 'New metadata' });
    pb.authStore.clear();
    signIn();

    await expect(pending).rejects.toMatchObject({ reason: 'session_changed' });
    // A rejected promise alone would miss a write sent for the new session.
    expect(records.create).not.toHaveBeenCalled();
  });

  it('blocks deletion after signing back in during ownership lookup', async () => {
    records.getOne.mockResolvedValue({ id: item.id, user: 'user-123' });
    const pending = service.delete(item.id);
    pb.authStore.clear();
    signIn();

    await expect(pending).rejects.toMatchObject({ reason: 'session_changed' });
    // A response rejected after deletion would still lose the record.
    expect(records.delete).not.toHaveBeenCalled();
  });

  it.each(['update', 'delete'] as const)('denies %s of another user’s record', async action => {
    records.getOne.mockResolvedValue({ id: item.id, user: 'other-user' });

    const pending =
      action === 'update' ? service.update(item.id, { name: 'New' }) : service.delete(item.id);

    await expect(pending).rejects.toSatisfy(ErrorHandler.isPocketBaseError);
    await expect(pending).rejects.toMatchObject({ type: 'permission' });
    // The ownership check must stop the request before it reaches the server.
    expect(records[action]).not.toHaveBeenCalled();
  });
});

it('counts projects for the explicit user and company', async () => {
  records.getList.mockResolvedValue({ items: [{ id: 'p1' }], totalItems: 4 });

  const count = await CompaniesService.getProjectCount('company-1', 'user-789');

  expect(records.getList).toHaveBeenCalledWith(
    1,
    1,
    expect.objectContaining({
      filter: 'user = "user-789" && company = "company-1"',
    })
  );
  expect(count).toBe(4);
});

it('shares one new publisher between simultaneous saves of the same trimmed name', async () => {
  records.getFirstListItem.mockRejectedValue(new ClientResponseError({ status: 404 }));
  records.create.mockResolvedValue({
    id: 'press',
    user: 'user-123',
    name: 'Étoile',
    website_url: 'https://example.test',
  });

  const results = await Promise.all([
    BookPublishersService.createIfNotExists({
      name: ' Étoile ',
      website_url: 'https://example.test',
    }),
    BookPublishersService.createIfNotExists({ name: 'Étoile' }),
  ]);

  expect(records.create).toHaveBeenCalledTimes(1);
  expect(records.create).toHaveBeenCalledWith({
    user: 'user-123',
    name: 'Étoile',
    website_url: 'https://example.test',
  });
  expect(results.map(item => item.id)).toStrictEqual(['press', 'press']);
});

it('stops a pending illustrator lookup when the same user signs back in', async () => {
  records.getFirstListItem.mockRejectedValue(new ClientResponseError({ status: 404 }));
  records.create.mockResolvedValue({ id: 'artist', user: 'user-123', name: 'Casey' });
  const pending = BookIllustratorsService.createIfNotExists({ name: 'Casey' });
  pb.authStore.clear();
  signIn();

  await expect(pending).rejects.toMatchObject({ reason: 'session_changed' });
  // A stale write must never reach the server, even if its result would be discarded.
  expect(records.create).not.toHaveBeenCalled();
});
