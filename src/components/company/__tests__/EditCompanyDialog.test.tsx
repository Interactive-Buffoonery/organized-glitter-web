import {
  afterEach,
  expect,
  it,
  renderWithProviders,
  screen,
  userEvent,
  vi,
  waitFor,
} from '@/test-utils';
// pb-boundary-ignore: stubs the client so the test covers the real service code
import { pb } from '@/lib/pocketbase';
import { signInForTest, clearTestSession } from '@/services/auth/__tests__/testSession';
import EditCompanyDialog from '../EditCompanyDialog';

afterEach(() => {
  vi.restoreAllMocks();
  clearTestSession();
});

it('clears a saved company website', async () => {
  signInForTest('owner');
  const company = { id: 'company', name: 'Gems', website_url: 'https://example.test' };
  // Keep ownership and duplicate checks real while simulating PocketBase PATCH semantics.
  let saved = { ...company, user: 'owner' };
  vi.spyOn(pb, 'send').mockImplementation(async (path, options) => {
    if (path.endsWith('/records'))
      return { items: [], totalItems: 0, totalPages: 0, page: 1, perPage: 1 };
    if (options?.method === 'PATCH')
      saved = { ...saved, ...JSON.parse(JSON.stringify(options.body)) };
    return saved;
  });
  const user = userEvent.setup();
  renderWithProviders(
    <EditCompanyDialog company={company} onClose={() => {}} onCloseAutoFocus={() => {}} />
  );
  await user.clear(screen.getByLabelText(/Website URL/));
  await user.click(screen.getByRole('button', { name: 'Update company' }));
  await waitFor(() => expect(saved.website_url).toBe(''));
});
