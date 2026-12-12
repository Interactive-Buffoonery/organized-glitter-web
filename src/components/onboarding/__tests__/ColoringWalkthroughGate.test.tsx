import { useNavigate, type NavigateFunction } from 'react-router-dom';
import { AuthProvider } from '@/contexts/AuthContext';
import { queryKeys } from '@/hooks/queries/queryKeys';
import { clearTestSession, signInForTest } from '@/services/auth/__tests__/testSession';
import {
  act,
  afterEach,
  createTestQueryClient,
  expect,
  it,
  renderWithProviders,
  screen,
} from '@/test-utils';
import { ColoringWalkthroughGate } from '../ColoringWalkthroughGate';

afterEach(() => act(clearTestSession));

it('keeps the welcome tour off project pages when navigating away from the dashboard', async () => {
  const queryClient = createTestQueryClient();
  const verticals = queryKeys.dashboardSettings.verticals('crafter');
  queryClient.setQueryDefaults(verticals, { gcTime: Infinity });
  queryClient.setQueryData(verticals, {
    diamond_painting: true,
    coloring_books: true,
  });
  let navigate: NavigateFunction;
  function LandingPage() {
    navigate = useNavigate();
    return <ColoringWalkthroughGate />;
  }

  renderWithProviders(
    <AuthProvider>
      <LandingPage />
    </AuthProvider>,
    { initialRoute: '/overview', queryClient }
  );
  act(() => signInForTest('crafter'));
  await screen.findByRole('dialog', { name: 'Welcome to Organized Glitter!' });

  await act(() => navigate('/projects/kit'));
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
});
