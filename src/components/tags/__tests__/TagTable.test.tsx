/**
 * Regression: TagTable "N projects" links must carry the tag ID, not the name.
 *
 * projects.service.ts filters tags via `project_tags_via_project.tag ?= {:tagId}`,
 * which only matches on the tag relation's ID. Before the fix, the link generated
 * `?tag=<name>` which silently returned zero projects on the dashboard; the link
 * looked like it worked but delivered an empty view.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import TagTable from '../TagTable';
import type { Tag } from '@/types/tag';

const deleteTagMutateMock = vi.hoisted(() => vi.fn());
const deleteColoringTagMutateMock = vi.hoisted(() => vi.fn());
const refetchTagStatsMock = vi.hoisted(() => vi.fn());
const refetchColoringTagStatsMock = vi.hoisted(() => vi.fn());
const tagStatsState = vi.hoisted(() => ({
  data: { 'tag-id-xyz': 3 } as Record<string, number>,
  isLoading: false,
  error: null as Error | null,
}));
const coloringTagStatsState = vi.hoisted(() => ({
  data: {
    'coloring-tag-id-abc': {
      books: 0,
      pages: 1,
    },
  },
  isLoading: false,
  error: null as Error | null,
}));

vi.mock('@/hooks/mutations/useDeleteTag', () => ({
  useDeleteTag: () => ({ mutate: deleteTagMutateMock, isPending: false }),
}));

vi.mock('@/hooks/mutations/coloring/useDeleteColoringTag', () => ({
  useDeleteColoringTag: () => ({ mutate: deleteColoringTagMutateMock, isPending: false }),
}));

vi.mock('@/hooks/queries/useTagStats', () => ({
  useTagStats: () => ({
    ...tagStatsState,
    refetch: refetchTagStatsMock,
  }),
}));

vi.mock('@/hooks/queries/coloring/useColoringTagStats', () => ({
  useTaggedPages: () => ({
    data: [{ id: 'page-one', book: 'book-one', number: 4, title: 'Flowers' }],
  }),
  useColoringTagStats: () => ({
    ...coloringTagStatsState,
    refetch: refetchColoringTagStatsMock,
  }),
}));

vi.mock('@/utils/logger', () => ({
  logger: { log: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
  createLogger: () => ({
    log: vi.fn(),
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
    debug: vi.fn(),
  }),
}));

vi.mock('../EditTagDialog', () => ({
  default: ({ tag, vocabulary }: { tag: Tag; vocabulary: string }) => (
    <button type="button" data-vocabulary={vocabulary}>
      Edit {tag.name}
    </button>
  ),
}));

const mockTag: Tag = {
  id: 'tag-id-xyz',
  userId: 'user-1',
  name: 'landscape',
  slug: 'landscape',
  color: '#3B82F6',
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-01T00:00:00Z',
};

const mockColoringTag: Tag = {
  id: 'coloring-tag-id-abc',
  userId: 'user-1',
  name: 'cozy',
  slug: 'cozy',
  color: '#14b8a6',
  createdAt: '2026-01-02T00:00:00Z',
  updatedAt: '2026-01-02T00:00:00Z',
};

describe('TagTable dashboard link', () => {
  beforeEach(() => {
    deleteTagMutateMock.mockClear();
    deleteColoringTagMutateMock.mockClear();
    refetchTagStatsMock.mockClear();
    refetchColoringTagStatsMock.mockClear();
    render(
      <MemoryRouter>
        <TagTable tags={[mockTag]} coloringTags={[mockColoringTag]} loading={false} />
      </MemoryRouter>
    );
  });

  it('links "N projects" to /dashboard with the tag ID, not the tag name', () => {
    for (const link of screen.getAllByRole('link', { name: /projects?$/i })) {
      expect(link).toHaveAttribute('href', '/dashboard?tag=tag-id-xyz');
    }
  });

  it('shows page-only tag usage and explains how to remove the tag', async () => {
    expect(screen.queryAllByText('Flowers, page 4')).toHaveLength(0);
    fireEvent.click(screen.getAllByText('1 coloring page')[0]);
    expect((await screen.findAllByRole('link', { name: 'Flowers, page 4' }))[0]).toHaveAttribute(
      'href',
      expect.stringContaining('/coloring/book-one/pages/page-one')
    );
    fireEvent.click(screen.getByRole('button', { name: 'Delete cozy' }));

    expect(screen.getByText(/remove it from books and pages first/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /^Delete$/ }));

    expect(deleteColoringTagMutateMock).toHaveBeenCalledWith(
      { id: 'coloring-tag-id-abc', name: 'cozy' },
      expect.objectContaining({ onSettled: expect.any(Function) })
    );
    expect(deleteTagMutateMock).not.toHaveBeenCalled();
  });

  it('offers editing for coloring tags with the coloring vocabulary', () => {
    expect(screen.getByRole('button', { name: 'Edit landscape' })).toHaveAttribute(
      'data-vocabulary',
      'diamond'
    );
    expect(screen.getByRole('button', { name: 'Edit cozy' })).toHaveAttribute(
      'data-vocabulary',
      'coloring'
    );
  });
});
