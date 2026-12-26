import '@testing-library/jest-dom/vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { ProjectFormValues } from '@/types/project';

import ProjectFormSections from '../ProjectFormSections';

const { compressImageMock } = vi.hoisted(() => ({ compressImageMock: vi.fn() }));

vi.mock('@/hooks/useProjectImageCompression', () => ({
  useProjectImageCompression: () => ({
    compressImage: compressImageMock,
    isCompressing: true,
    compressionProgress: null,
  }),
}));
vi.mock('@/components/tags/InlineTagManager', () => ({ InlineTagManager: () => null }));
vi.mock('@/lib/notifications', () => ({ notify: vi.fn(), notifyError: vi.fn() }));
vi.mock('@/components/projects/form-sections/ProjectTitleSection', () => ({
  ProjectTitleSection: () => null,
}));
vi.mock('@/components/projects/form-sections/ProjectSpecsSection', () => ({
  ProjectSpecsSection: () => null,
}));
vi.mock('@/components/projects/form-sections/ProjectDatesSection', () => ({
  ProjectDatesSection: () => null,
}));
vi.mock('@/components/projects/form-sections/ProjectSourceNotesSection', () => ({
  ProjectSourceNotesSection: () => null,
}));
vi.mock('@/components/projects/form-sections/ProjectStatusSection', () => ({
  ProjectStatusSection: () => null,
}));
vi.mock('@/components/projects/form-sections/ProjectKitInfoSection', () => ({
  ProjectKitInfoSection: () => null,
}));
vi.mock('@/components/projects/form-sections/ProjectCoverImageSection', () => ({
  ProjectCoverImageSection: ({
    imageUrl,
    cropFile,
    isCropDialogOpen,
    onImageChange,
    onImageRemove,
  }: {
    imageUrl: string;
    cropFile: File | null;
    isCropDialogOpen: boolean;
    onImageChange: (event: React.ChangeEvent<HTMLInputElement>) => void;
    onImageRemove: () => void;
  }) => (
    <>
      <img alt="Project preview" src={imageUrl || undefined} />
      <button type="button" id="project-image-trigger">
        Choose cover
      </button>
      <input
        hidden
        id="project-image-input"
        aria-label="Project image"
        type="file"
        onChange={onImageChange}
      />
      {imageUrl ? (
        <button type="button" onClick={onImageRemove}>
          Remove image
        </button>
      ) : null}
      {isCropDialogOpen ? <div role="dialog">{cropFile?.name}</div> : null}
    </>
  ),
}));

const savedProject = {
  id: 'kit',
  userId: 'owner',
  title: 'Project',
  status: 'wishlist' as const,
  createdAt: '2026-01-01',
  updatedAt: '2026-01-01',
  imageUrl: 'https://example.test/cover.jpg',
  album: Array.from({ length: 20 }, (_, i) => `photo-${i}.jpg`),
};

describe('ProjectFormSections image lifecycle', () => {
  beforeEach(() => {
    compressImageMock.mockReset();
    vi.stubGlobal(
      'URL',
      Object.assign(URL, {
        createObjectURL: vi.fn(() => 'blob:project-preview'),
        revokeObjectURL: vi.fn(),
      })
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('keeps a restored image removed after the user clears it', () => {
    const file = new File(['image'], 'restored.jpg', { type: 'image/jpeg' });

    function Harness() {
      const [formData, setFormData] = useState<ProjectFormValues>({
        title: 'Project',
        status: 'wishlist',
        company: '',
        artist: '',
        imageFile: file,
        imageRemoved: false,
        tags: [],
      });
      return (
        <ProjectFormSections
          formData={formData}
          companies={[]}
          artists={[]}
          isSubmitting={false}
          onChange={setFormData}
        />
      );
    }

    render(<Harness />);
    fireEvent.click(screen.getByRole('button', { name: 'Remove image' }));
    expect(screen.getByRole('img', { name: 'Project preview' })).not.toHaveAttribute('src');
  });
  it.each([
    [19, true],
    [20, false],
  ] as const)('removes a saved cover with %i album photos', async (count, archive) => {
    let latest: ProjectFormValues | undefined;

    function Harness() {
      const [formData, setFormData] = useState<ProjectFormValues>({
        title: 'Project',
        status: 'wishlist',
        company: '',
        artist: '',
        imageUrl: 'https://example.test/cover.jpg',
        imageRemoved: false,
        tags: [],
      });
      latest = formData;
      return (
        <ProjectFormSections
          savedProject={{ ...savedProject, album: savedProject.album.slice(0, count) }}
          formData={formData}
          companies={[]}
          artists={[]}
          isSubmitting={false}
          onChange={setFormData}
        />
      );
    }

    render(<Harness />);
    fireEvent.click(screen.getByRole('button', { name: 'Remove image' }));
    if (!archive) {
      expect(latest?.imageRemoved).toBe(false);
      expect(screen.getByRole('alertdialog')).toHaveAccessibleName('Album full');
      fireEvent.click(screen.getByRole('button', { name: 'Delete photo' }));
    }
    expect(latest).toMatchObject({ imageRemoved: true, archivePreviousImage: archive });
    await waitFor(() => expect(screen.getByRole('button', { name: 'Choose cover' })).toHaveFocus());
  });

  it.each([
    ['the button had focus', true],
    ['the click did not focus the button, as in Safari', false],
  ])('returns focus to the remove button on cancel when %s', async (_label, focusFirst) => {
    render(
      <ProjectFormSections
        savedProject={savedProject}
        formData={{
          title: 'Project',
          status: 'wishlist',
          company: '',
          artist: '',
          imageUrl: 'https://example.test/cover.jpg',
          imageRemoved: false,
          tags: [],
        }}
        companies={[]}
        artists={[]}
        isSubmitting={false}
        onChange={() => {}}
      />
    );
    const remove = screen.getByRole('button', { name: 'Remove image' });
    if (focusFirst) remove.focus();
    fireEvent.click(remove);
    fireEvent.click(await screen.findByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(remove).toHaveFocus());
  });
});
