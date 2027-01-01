import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ProjectByline, ProjectDateRows } from './ProjectDetailFacts';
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
  it.each([
    ['progress', {}, ['Edit Started date: add start date', 'Edit Finished date: add finish date']],
    ['completed', {}, ['Edit Started date: add start date', 'Edit Finished date: add finish date']],
    [
      'stash',
      { dateCompleted: `${new Date().getUTCFullYear()}-03-18` },
      ['Edit Finished date: Mar 18'],
    ],
    ['stash', {}, []],
  ] as const)('shows Started and Finished for a %s kit with %o', (status, dates, names) => {
    render(<ProjectDateRows project={{ ...project, status, ...dates }} />);
    expect(
      screen.queryAllByRole('button').map(button => button.getAttribute('aria-label'))
    ).toStrictEqual(names);
  });
  it.each([
    ['progress', 'Started', 'dateStarted'],
    ['onhold', 'Started', 'dateStarted'],
    ['progress', 'Finished', 'dateCompleted'],
    ['completed', 'Finished', 'dateCompleted'],
  ] as const)('saves today to the %s kit %s date', async (status, label, key) => {
    mutate.mockClear();
    render(<ProjectDateRows project={{ ...project, status }} />);
    fireEvent.click(screen.getByRole('button', { name: new RegExp('Edit ' + label + ' date') }));
    fireEvent.click(await screen.findByRole('button', { name: 'Today' }));
    expect(mutate).toHaveBeenCalledWith(
      { projectId: 'kit', [key]: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/) },
      expect.anything()
    );
  });
  it('keeps a saved finish date editable after completion', () => {
    render(
      <ProjectDateRows project={{ ...project, status: 'completed', dateCompleted: '2026-03-18' }} />
    );
    expect(screen.getByRole('button', { name: /Edit Finished date: Mar 18/ })).toBeVisible();
  });
});
