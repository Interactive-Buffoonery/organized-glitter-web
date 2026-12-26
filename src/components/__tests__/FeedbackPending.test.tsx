import '@testing-library/jest-dom/vitest';
import {
  fireEvent,
  it,
  expect,
  renderWithProviders,
  screen,
  userEvent,
  waitFor,
} from '@/test-utils';
import FeedbackDialog from '../FeedbackDialog';

it('locks draft fields only while feedback delivery is pending', async () => {
  const user = userEvent.setup();
  renderWithProviders(<FeedbackDialog isOpen onOpenChange={() => {}} />);
  const message = screen.getByLabelText('Message');
  await user.type(message, 'Please add a new color.');
  fireEvent.click(screen.getByRole('button', { name: 'Submit feedback' }));
  expect(message).toBeDisabled();
  expect(screen.getByLabelText('Email')).toBeDisabled();
  expect(screen.getByLabelText('Name')).toBeDisabled();
  await waitFor(() => expect(message).toBeEnabled());
});
