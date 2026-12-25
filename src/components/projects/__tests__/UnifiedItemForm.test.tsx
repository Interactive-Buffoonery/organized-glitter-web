import '@testing-library/jest-dom/vitest';
import { within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { renderWithProviders } from '@/test-utils';
import { ColoringBookForm } from '@/components/coloring/ColoringBookForm';
import type { ProjectFormValues } from '@/types/project';
import ProjectFormSections from '../ProjectFormSections';

vi.mock('@/hooks/useAuth', () => ({
  useAuth: () => ({ user: { id: 'user-1' }, initialCheckComplete: true }),
}));
vi.mock('@/components/notes/RichTextEditor.lazy', () => ({
  default: () => <textarea aria-label="Project notes" />,
}));
vi.mock('@/components/image/ImageCropDialog', () => ({ ImageCropDialog: () => null }));

const sections = ['Basics', 'Cover', 'Status', 'Tags', 'Details', 'Dates', 'Source and notes'];

describe('unified item form layout', () => {
  it.each([
    ['project', 'page'],
    ['book', 'page'],
    ['book', 'drawer'],
  ] as const)('orders the %s %s sections', (kind, layout) => {
    const { container } = renderWithProviders(
      kind === 'project' ? (
        <div className="grid lg:grid-cols-[minmax(0,1fr)_320px]">
          <ProjectFormSections
            formData={{ title: '', status: 'wishlist', tags: [] } as ProjectFormValues}
            companies={[]}
            artists={[]}
            isSubmitting={false}
            onChange={vi.fn()}
          />
        </div>
      ) : (
        <ColoringBookForm
          layout={layout}
          publishers={[]}
          illustrators={[]}
          submitLabel="Add book"
          onCancel={vi.fn()}
          onSubmit={vi.fn()}
          onCreatePublisher={vi.fn()}
          onCreateIllustrator={vi.fn()}
        />
      )
    );
    const form = within(container);
    expect(form.getAllByRole('heading', { level: 3 }).map(node => node.textContent)).toEqual(
      sections
    );
    const basics = form.getByRole('heading', { name: 'Basics' }).closest('section')!;
    expect(within(basics).getByLabelText('Title *')).toBeInTheDocument();
    for (const label of kind === 'project' ? ['Company', 'Artist'] : ['Publisher', 'Illustrator']) {
      expect(within(basics).getByText(label)).toBeInTheDocument();
    }
    const sidebar = form.getByRole('complementary');
    expect(
      within(sidebar)
        .getAllByRole('heading')
        .map(node => node.textContent)
    ).toEqual(['Cover', 'Status', 'Tags']);
    const status = form.getByRole('combobox', { name: 'Status' });
    expect(status).toHaveTextContent(kind === 'project' ? 'Wishlist' : 'Purchased');
    const dates = form.getByRole('heading', { name: 'Dates' }).closest('section')!;
    for (const label of ['Purchased', 'Received', 'Started', 'Completed']) {
      expect(within(dates).getByLabelText(label)).toBeInTheDocument();
    }
  });
});
