import { pb } from '@/lib/pocketbase';
import { createFilter } from './filterBuilder';

export type NoteDayRange = { from: string; to: string };

export interface NoteFeedScope {
  collectionIds?: string[] | null;
  dates?: NoteDayRange | null;
  includeArchived?: boolean;
  includeDestashed?: boolean;
}

export function collectionMembershipFilter(
  target: 'project' | 'page',
  collectionIds: string[],
  prefix = ''
) {
  if (!collectionIds.length) return 'id = ""';
  const relation =
    target === 'project'
      ? 'craft_collection_projects_via_project'
      : 'craft_collection_pages_via_page';
  return `(${collectionIds.map(id => pb.filter(`${prefix}${relation}.parent ?= {:id}`, { id })).join(' || ')})`;
}

export function noteFeedFilters(
  target: 'project' | 'page',
  options: NoteFeedScope & { year?: number; hasImage?: boolean }
) {
  const dates = options.dates;
  const dateFilter = dates
    ? createFilter().dateRange('date', {
        startDate: `${dates.from} 00:00:00.000Z`,
        endDate: `${dates.to} 23:59:59.999Z`,
      })
    : createFilter().dateRange('date', { year: options.year });
  const status = target === 'project' ? 'project.status' : 'page.book.status';

  return [
    dateFilter.build(),
    options.hasImage ? createFilter().notEquals('image', '').build() : '',
    options.collectionIds
      ? collectionMembershipFilter(target, options.collectionIds, `${target}.`)
      : '',
    options.includeArchived === false
      ? pb.filter(`${status} != {:status}`, { status: 'archived' })
      : '',
    options.includeDestashed === false
      ? pb.filter(`${status} != {:status}`, { status: 'destashed' })
      : '',
  ].filter(Boolean);
}
