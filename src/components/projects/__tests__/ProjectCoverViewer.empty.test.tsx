import '@testing-library/jest-dom/vitest';
import { createMockProject, expect, it, renderWithProviders, screen } from '@/test-utils';
import { ProjectCoverViewer } from '../ProjectCoverViewer';

it('shows the cover without album controls when the album is empty', () => {
  const project = createMockProject({
    title: 'Kit',
    imageUrl: '/files/cover.jpg',
    album: undefined,
  });
  renderWithProviders(<ProjectCoverViewer project={project} />);
  expect(screen.getByRole('img', { name: 'Kit' })).toHaveAttribute('src', '/files/cover.jpg');
  expect(screen.queryByRole('button', { name: 'Next photo' })).not.toBeInTheDocument();
  expect(
    screen.queryByRole('button', { name: /^Show (cover|previous cover)/ })
  ).not.toBeInTheDocument();
});
