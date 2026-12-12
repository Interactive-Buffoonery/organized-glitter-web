import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ProjectByline, ProjectSpecs, ProjectDateRows } from './ProjectDetailFacts';
import { getVisibleProjectDates } from './projectDetailDates';
import type { ProjectType } from '@/types/project';

vi.mock('@/hooks/useUserTimezone', () => ({ useUserTimezone: () => 'UTC' }));
const mutate = vi.hoisted(() => vi.fn());
vi.mock('@/hooks/mutations/useProjectDetailMutations', () => ({
  useUpdateProjectDatesSectionMutation: () => ({ mutate, isPending: false }),
}));
const project: ProjectType = {
  id: 'kit',
  userId: 'owner',
  title: 'Moonlit Fox Garden',
  status: 'stash',
  createdAt: '',
  updatedAt: '',
};

describe('project detail facts', () => {
  it('keeps all four empty specs and opens only the selected field', () => {
    const edit = vi.fn();
    render(<ProjectSpecs project={project} onEdit={edit} />);
    expect(screen.getAllByText('Add')).toHaveLength(4);
    fireEvent.click(screen.getByRole('button', { name: 'Add drill shape' }));
    expect(edit).toHaveBeenCalledExactlyOnceWith('drillShape');
    expect(screen.getByText('size')).toBeVisible();
    expect(screen.getByText('drills')).toBeVisible();
    expect(screen.getByText('colors')).toBeVisible();
  });
  it('keeps a saved spec value in its accessible name', () => {
    render(<ProjectSpecs project={{ ...project, colorCount: 58 }} onEdit={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'Edit 58 colors' })).toBeVisible();
  });
  it('links the company to its website separately from the kit and credits the artist', () => {
    render(
      <ProjectByline
        companyWebsite="https://example.com/studio"
        project={{
          ...project,
          company: 'Diamond Art Club',
          artist: 'Lena',
          sourceUrl: 'https://example.com/kit',
        }}
      />
    );
    expect(screen.getByRole('link', { name: /Diamond Art Club/ })).toHaveAttribute(
      'href',
      'https://example.com/studio'
    );
    expect(screen.getByText(/art by Lena/)).toBeVisible();
  });
  it('keeps the company plain when only the kit has a URL', () => {
    render(
      <ProjectByline
        project={{ ...project, company: 'Diamond Art Club', sourceUrl: 'https://example.com/kit' }}
      />
    );
    expect(screen.getByText('Diamond Art Club')).toBeVisible();
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });
  it('shows only the next missing date alongside all saved dates', () => {
    expect(
      getVisibleProjectDates({
        ...project,
        datePurchased: '2026-01-12',
        dateStarted: '2026-03-04',
      }).map(date => date.key)
    ).toEqual(['datePurchased', 'dateReceived', 'dateStarted']);
    expect(getVisibleProjectDates(project).map(date => date.key)).toEqual(['datePurchased']);
    expect(
      getVisibleProjectDates({
        ...project,
        datePurchased: '2026-01-12',
        dateReceived: '2026-02-02',
        dateStarted: '2026-03-04',
      }).at(-1)?.addLabel
    ).toBe('add finish date');
  });
  it.each([
    ['progress', 'Started', 'dateStarted'],
    ['onhold', 'Started', 'dateStarted'],
    ['completed', 'Finished', 'dateCompleted'],
  ] as const)('saves today to the relevant date for %s', async (status, label, key) => {
    mutate.mockClear();
    render(<ProjectDateRows project={{ ...project, status }} primary />);
    fireEvent.click(screen.getByRole('button', { name: new RegExp('Edit ' + label + ' date') }));
    fireEvent.click(await screen.findByRole('button', { name: 'Today' }));
    expect(mutate).toHaveBeenCalledWith(
      { projectId: 'kit', [key]: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/) },
      expect.anything()
    );
  });
  it('keeps a saved finish date editable after completion', () => {
    render(
      <ProjectDateRows
        project={{ ...project, status: 'completed', dateCompleted: '2026-03-18' }}
        primary
      />
    );
    expect(screen.getByRole('button', { name: /Edit Finished date: Mar 18/ })).toBeVisible();
  });
});
