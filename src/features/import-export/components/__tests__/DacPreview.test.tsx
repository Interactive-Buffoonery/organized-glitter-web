import { AuthProvider } from '@/contexts/AuthContext';
import { MetadataProvider } from '@/contexts/MetadataContext';
import { act, expect, it, renderWithProviders, screen, userEvent } from '@/test-utils';
import { DataImportExportSections } from '../DataImportExportSections';

it.each(['Date,Products\n2024-04-04,Old Kit', 'wrong,headers'])(
  'ignores a late DAC preview for %s',
  async csv => {
    const user = userEvent.setup();
    renderWithProviders(
      <AuthProvider>
        <MetadataProvider>
          <DataImportExportSections accountId="test" />
        </MetadataProvider>
      </AuthProvider>
    );
    const input = screen.getByLabelText('Diamond Art Club CSV file');
    const read = Promise.withResolvers<ArrayBuffer>();
    // Control when the browser finishes reading the first file.
    const slow = new File([csv], 'slow.csv');
    const bytes = await slow.arrayBuffer();
    slow.arrayBuffer = () => read.promise;
    await user.upload(input, slow);
    await user.upload(input, new File(['Date,Products\n2024-04-04,New Kit'], 'new.csv'));
    await screen.findByText('New Kit');
    await act(async () => read.resolve(bytes));
    expect(screen.getByText('New Kit')).toBeVisible();
  }
);
