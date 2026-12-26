import '@testing-library/jest-dom/vitest';
import { it, expect, renderWithProviders, screen, userEvent } from '@/test-utils';
import { DefinitionTerm } from '../StatsPrimitives';

it('keeps the definition open after the first click focuses the term', async () => {
  const user = userEvent.setup();
  renderWithProviders(<DefinitionTerm definition="Ready to start">Kitted up</DefinitionTerm>);
  const term = screen.getByRole('button', { name: 'Kitted up' });
  await user.click(term);
  expect(term).toHaveAccessibleDescription('Ready to start');
});
