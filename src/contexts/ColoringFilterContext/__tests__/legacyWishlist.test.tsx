import { AuthProvider } from '@/contexts/AuthContext';
import { useLocation } from 'react-router-dom';
import { it, expect, renderWithProviders, screen } from '@/test-utils';
import { ColoringFilterProvider } from '../ColoringFilterContext';

function CurrentSearch() {
  return <output>{useLocation().search}</output>;
}

it('replaces legacy ownership with a removable wishlist status', async () => {
  renderWithProviders(
    <AuthProvider>
      <ColoringFilterProvider user={null}>
        <CurrentSearch />
      </ColoringFilterProvider>
    </AuthProvider>,
    { initialRoute: '/dashboard?craft=coloring&ownership=wishlist' }
  );
  expect((await screen.findByText(/status=wishlist/)).textContent).toBe(
    '?craft=coloring&status=wishlist'
  );
});
