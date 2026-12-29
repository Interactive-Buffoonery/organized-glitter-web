import { expect, it, renderWithProviders, screen, userEvent } from '@/test-utils';
import { CollectionEditor } from './CollectionEditor';

it.each([
  ['Start date', 'End date', 'Enter an end date or remove both dates.'],
  ['End date', 'Start date', 'Enter a start date or remove both dates.'],
])('focuses the missing field when only %s is filled', async (filled, missing, message) => {
  const user = userEvent.setup();
  renderWithProviders(
    <CollectionEditor user="owner" onClose={() => {}} onSave={() => {}} onDelete={() => {}} />
  );
  await user.type(screen.getByRole('textbox', { name: 'Name' }), 'Winter');
  await user.click(screen.getByRole('button', { name: /Add dates/ }));
  await user.type(screen.getByRole('textbox', { name: filled }), '2027-01-05');
  await user.click(screen.getByRole('button', { name: 'Create collection' }));
  const field = screen.getByRole('textbox', { name: missing });
  expect(field).toHaveFocus();
  expect(field).toBeInvalid();
  expect(field).toHaveAccessibleDescription(message);
});
