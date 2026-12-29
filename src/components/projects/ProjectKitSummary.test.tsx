import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { ProjectType } from '@/types/project';
import { ProjectKitAbout } from './ProjectKitSummary';

// useUserTimezone reads AuthProvider, which this component test does not mount.
vi.mock('@/hooks/useUserTimezone', () => ({ useUserTimezone: () => 'UTC' }));

const project: ProjectType = {
  id: 'project-1',
  userId: 'user-1',
  title: 'Aurora Wolves',
  status: 'stash',
  company: 'Jolly Gem Shop',
  datePurchased: '2024-03-02',
  createdAt: '',
  updatedAt: '',
};

describe('About this kit', () => {
  it('opens the edit drawer from the heading Edit link and from Add on an empty row', () => {
    const onEdit = vi.fn();
    render(<ProjectKitAbout project={project} onEdit={onEdit} />);

    fireEvent.click(screen.getByRole('button', { name: 'Edit kit details' }));
    fireEvent.click(screen.getByRole('button', { name: 'Add Artist' }));

    expect(onEdit).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Jolly Gem Shop|Mar 2/ })).not.toBeInTheDocument();
    expect(screen.getByText('Jolly Gem Shop')).toBeVisible();
    expect(screen.getByText('Mar 2, 2024')).toBeVisible();
  });

  it.each([
    ['https://shop.example.com/kits/aurora?ref=1', 'https://shop.example.com/kits/aurora?ref=1'],
    ['javascript:alert(1)', null],
    ['Etsy order 4417', null],
  ] as const)('shows the kit link %s by site name, linking only safe URLs', (sourceUrl, href) => {
    render(<ProjectKitAbout project={{ ...project, sourceUrl }} onEdit={vi.fn()} />);

    if (href) {
      const link = screen.getByRole('link', { name: 'shop.example.com' });
      expect(link).toHaveAttribute('href', href);
      expect(link).toHaveAttribute('target', '_blank');
      expect(link).toHaveAttribute('rel', 'noreferrer');
      expect(document.images).toHaveLength(0);
    } else {
      expect(screen.getByText(sourceUrl)).toBeVisible();
      expect(screen.queryByRole('link')).not.toBeInTheDocument();
    }
  });
});
