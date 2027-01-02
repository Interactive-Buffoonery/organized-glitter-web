import '@testing-library/jest-dom/vitest';
import { createMockProject, expect, it, renderWithProviders, screen } from '@/test-utils';
import { CanvasSections } from './CanvasSections';

it.each([
  { done: [], detail: 'Complete a section to estimate the time left.' },
  { done: ['A1'], detail: 'About 1 hour' },
  { done: ['A1', 'B1'], detail: '1 hour logged' },
])('shows time only after a session is saved with $done checked', ({ done, detail }) => {
  const project = createMockProject({ canvasSections: { cols: 2, rows: 1, done } });
  const grid = (totalMinutes: number) => (
    <CanvasSections
      project={{ ...project, totalMinutes }}
      open
      onOpenChange={() => {}}
      actionsRef={{ current: null }}
    />
  );

  const { rerender } = renderWithProviders(grid(0));
  const dialog = screen.getByRole('dialog', { name: 'Canvas sections' });
  expect(dialog).toHaveTextContent(`${done.length} of 2 complete`);
  expect(dialog).not.toHaveTextContent(/time|logged/i);

  rerender(grid(60));
  expect(screen.getByText(detail)).toBeVisible();
});
