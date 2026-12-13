import { render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import { ColoringBookNotesSection } from './ColoringBookNotesSection';

it.each([
  ['<img src="/unavailable">', null, true],
  ['<p>Palette</p>\n\n<https://example.com>', 'Palette <https://example.com>', false],
  ['<p>Try a blue palette</p>', 'Try a blue palette', false],
  ['<strong>Blue</strong> for the border', 'Blue for the border', false],
  ['<p>Try a blue palette</p>\n\nFinish the border', 'Try a blue palette Finish the border', false],
] as const)('keeps the book note readable for %s', (notes, preview, needsHint) => {
  render(
    <ColoringBookNotesSection
      bookId="garden"
      notes={notes}
      readOnly={false}
      onSave={async () => {}}
    />
  );
  if (preview) expect(screen.getByText(preview)).toBeVisible();
  const hint = screen.queryByText(/older format.*edit/i);
  if (needsHint) expect(hint).toBeVisible();
  else expect(hint).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Edit notes' })).toBeEnabled();
});
