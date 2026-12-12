import { render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import { ColoringBookNotesSection } from './ColoringBookNotesSection';

it.each([
  ['<p>Try a blue palette</p>', /older format.*edit/i],
  ['<strong>Blue</strong> for the border', /Blue for the border/],
] as const)('keeps the book note readable for %s', (notes, expected) => {
  render(
    <ColoringBookNotesSection
      bookId="garden"
      notes={notes}
      readOnly={false}
      onSave={async () => {}}
    />
  );
  expect(screen.getByText(expected)).toBeVisible();
  expect(screen.getByRole('button', { name: 'Edit notes' })).toBeEnabled();
});
