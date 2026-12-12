import { render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import { ColoringBookNotesSection } from './ColoringBookNotesSection';

it('directs the owner to edit an older HTML book note when Markdown hides its text', () => {
  render(
    <ColoringBookNotesSection
      bookId="garden"
      notes="<p>Try a blue palette</p>"
      readOnly={false}
      onSave={async () => {}}
    />
  );
  expect(screen.getByText(/older format.*edit/i)).toBeVisible();
  expect(screen.getByRole('button', { name: 'Edit notes' })).toBeEnabled();
});
