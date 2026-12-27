import type { QueryClient } from '@tanstack/react-query';

import { queryKeys } from '@/hooks/queries/queryKeys';
import { invalidateNotesFeedQueries } from '@/hooks/queries/notesFeedCache';

type ProjectListItem = { id: string; [key: string]: unknown };
type ProjectListPage = { projects: ProjectListItem[]; totalItems: number };
type ProjectListCache = { pages: ProjectListPage[] };

type ProjectDetailCache = {
  id: string;
  [key: string]: unknown;
};

const isProjectListCache = (value: unknown): value is ProjectListCache => {
  return (
    typeof value === 'object' &&
    value !== null &&
    'pages' in value &&
    Array.isArray((value as ProjectListCache).pages)
  );
};

const isProjectDetailCache = (value: unknown): value is ProjectDetailCache => {
  return typeof value === 'object' && value !== null && 'id' in value;
};

export const patchProjectDetail = (cachedValue: unknown, patch: Partial<ProjectDetailCache>) => {
  if (!isProjectDetailCache(cachedValue)) return cachedValue;
  return { ...cachedValue, ...patch };
};

export const patchProjectInLists = (
  cachedValue: unknown,
  projectId: string,
  patch: Partial<ProjectListItem>
) => {
  if (!isProjectListCache(cachedValue)) return cachedValue;

  let didChange = false;
  const pages = cachedValue.pages.map(page => ({
    ...page,
    projects: page.projects.map(project => {
      if (project.id !== projectId) return project;
      didChange = true;
      return { ...project, ...patch };
    }),
  }));

  return didChange ? { ...cachedValue, pages } : cachedValue;
};

export const removeProjectFromLists = (cachedValue: unknown, projectId: string) => {
  if (!isProjectListCache(cachedValue)) return cachedValue;
  if (!cachedValue.pages.some(page => page.projects.some(({ id }) => id === projectId)))
    return cachedValue;

  return {
    ...cachedValue,
    pages: cachedValue.pages.map((page, index) => ({
      ...page,
      projects: page.projects.filter(({ id }) => id !== projectId),
      // The first page holds the total for the whole list.
      totalItems: index === 0 ? Math.max(0, page.totalItems - 1) : page.totalItems,
    })),
  };
};

export const invalidateProjectDetailAndProgressNotes = (
  queryClient: QueryClient,
  projectId: string
) => {
  return Promise.allSettled([
    queryClient.invalidateQueries({
      queryKey: queryKeys.projects.detail(projectId),
      exact: true,
    }),
    queryClient.invalidateQueries({
      queryKey: queryKeys.progressNotes.lists(),
    }),
    invalidateNotesFeedQueries(queryClient),
  ]);
};
