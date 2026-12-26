import '@testing-library/jest-dom/vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { ProjectType } from '@/types/project';

import { ProjectCoverViewer } from '../ProjectCoverViewer';

const { mutateAsync } = vi.hoisted(() => ({ mutateAsync: vi.fn() }));

vi.mock('@/hooks/mutations/useProjectCoverAlbum', () => ({
  useProjectCoverAlbum: () => ({ mutateAsync, isPending: false }),
}));
vi.mock('@/components/image/PrivateFileImage', () => ({
  PrivateFileImage: ({ src }: { src: string }) => <img alt="" src={src} />,
}));
vi.mock('@/components/projects/ImageGallery', () => ({
  default: ({
    imageUrl,
    alt,
    overlay,
  }: {
    imageUrl: string;
    alt: string;
    overlay?: React.ReactNode;
  }) => (
    <>
      <img alt={alt} src={imageUrl} />
      {overlay}
    </>
  ),
}));
vi.mock('@/components/projects/ProjectCoverImageEditor', () => ({
  default: ({ mode }: { mode?: string }) => (
    <span>{mode === 'album' ? 'add-tile' : 'replace'}</span>
  ),
}));
vi.mock('@/lib/pocketbase', () => ({
  resolveFileUrl: (_c: string, _id: string, file: string, thumb?: string) =>
    `/files/${file}${thumb ? `?thumb=${thumb}` : ''}`,
}));
vi.mock('@/lib/notifications/notify', () => ({ notifyError: vi.fn(), notifySuccess: vi.fn() }));

const project = {
  id: 'p1',
  title: 'Kit',
  imageUrl: '/api/files/cover.jpg',
  album: ['old1.jpg', 'old2.jpg'],
} as ProjectType;

describe('ProjectCoverViewer', () => {
  beforeEach(() => mutateAsync.mockReset().mockResolvedValue(undefined));

  it('renders the cover first with album thumbnails', () => {
    render(<ProjectCoverViewer project={project} />);
    expect(screen.getByRole('img', { name: 'Kit' })).toHaveAttribute('src', '/api/files/cover.jpg');
    const cover = screen.getByRole('button', { name: 'Show cover' });
    expect(cover).toHaveAttribute('aria-current', 'true');
    expect(within(cover).getByRole('presentation')).toHaveAttribute(
      'src',
      '/api/files/cover.jpg?thumb=480x600f'
    );
    expect(screen.getByRole('button', { name: 'Show previous cover 2' })).toBeInTheDocument();
    expect(screen.queryByText('Previous cover')).not.toBeInTheDocument();
  });

  it('sets an album photo as the cover', async () => {
    render(<ProjectCoverViewer project={project} />);
    fireEvent.click(screen.getByRole('button', { name: 'Next photo' }));
    expect(screen.getByText('Previous cover')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Set as cover' }));
    await waitFor(() =>
      expect(mutateAsync).toHaveBeenCalledWith({ type: 'set-cover', filename: 'old1.jpg' })
    );
  });

  it('deletes an album photo after confirming', async () => {
    render(<ProjectCoverViewer project={project} />);
    fireEvent.click(screen.getByRole('button', { name: 'Show previous cover 2' }));
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Delete' }));
    await waitFor(() =>
      expect(mutateAsync).toHaveBeenCalledWith({ type: 'delete-photo', filename: 'old2.jpg' })
    );
  });

  it('shows only the add tile when the album is empty', () => {
    render(<ProjectCoverViewer project={{ ...project, album: undefined }} />);
    expect(screen.queryByRole('button', { name: 'Next photo' })).not.toBeInTheDocument();
  });
  it('numbers album photos from 1 when there is no cover', () => {
    render(<ProjectCoverViewer project={{ ...project, imageUrl: undefined }} />);
    expect(screen.getByRole('button', { name: 'Show previous cover 1' })).toHaveAttribute(
      'aria-current',
      'true'
    );
    expect(screen.queryByRole('button', { name: 'Show cover' })).not.toBeInTheDocument();
  });
});
