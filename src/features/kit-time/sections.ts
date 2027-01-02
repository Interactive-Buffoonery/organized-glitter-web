import type { Project } from '@/types/project';

export type CanvasGrid = NonNullable<Project['canvasSections']>;

export function sectionProgress(total: number, done: number, minutes: number) {
  return {
    percent: done === total ? 100 : Math.min(99, Math.round((done / total) * 100)),
    left: done && minutes ? Math.round(((total - done) * minutes) / done) : null,
  };
}
