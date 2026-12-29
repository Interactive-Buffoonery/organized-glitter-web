import JSZip from 'jszip';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { AuthContext } from '@/contexts/AuthContext';
import GemsFlowImport from '@/features/import-export/gemsflow/GemsFlowImport';
import { ProgressPhotoImport } from '@/features/progress-photos/ProgressPhotoImport';
import { useBulkPhotoImport } from '@/hooks/useBulkPhotoImport';
import { useDataArchiveExport } from '@/hooks/useDataArchiveExport';
import { useDataArchiveImport } from '@/hooks/useDataArchiveImport';
import { useProjectImport } from '@/hooks/useProjectImport';
import { clearTestSession, signInForTest } from '@/services/auth/__tests__/testSession';
import { renderWithProviders, screen, userEvent, waitFor } from '@/test-utils';
import { requestAutomaticReload } from './automaticReload';

// The app's client needs IndexedDB, which jsdom does not have. Requests still go through fetch.
vi.mock('@/lib/pocketbase', async () => {
  const { default: PocketBase, BaseAuthStore } = await import('pocketbase');
  return { pb: new PocketBase('http://127.0.0.1', new BaseAuthStore()).autoCancellation(false) };
});

let requests: string[];
let respond: () => void;

beforeEach(() => {
  requests = [];
  const answered = new Promise<void>(resolve => {
    respond = resolve;
  });
  vi.stubGlobal('fetch', async (url: string) => {
    requests.push(url);
    await answered;
    return Response.json({ page: 1, perPage: 500, totalItems: 0, totalPages: 0, items: [] });
  });
  // jsdom has no object URLs or image decoding.
  vi.stubGlobal(
    'URL',
    Object.assign(URL, { createObjectURL: () => 'blob:test', revokeObjectURL: () => {} })
  );
  signInForTest('user-1', { verified: true });
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  clearTestSession();
});

function CsvImport() {
  const { importProjectsFromCSV } = useProjectImport();
  const file = new File(['Title\nMoon Fox\n'], 'kits.csv');
  return (
    <button type="button" onClick={() => void importProjectsFromCSV(file)}>
      Start
    </button>
  );
}

function BackupRestore() {
  const { importArchive } = useDataArchiveImport();
  const parts = [new File(['1'], 'part-1.zip'), new File(['2'], 'part-2.zip')];
  return (
    <button type="button" onClick={() => void importArchive(parts)}>
      Start
    </button>
  );
}

function BackupExport() {
  const { exportArchive } = useDataArchiveExport();
  return (
    <button type="button" onClick={() => void exportArchive()}>
      Start
    </button>
  );
}

function BulkPhotos() {
  const { analyzeFileList } = useBulkPhotoImport();
  const files = [new File(['photo'], 'moon-fox.png', { type: 'image/png' })];
  return (
    <button type="button" onClick={() => void analyzeFileList(files)}>
      Start
    </button>
  );
}

const clickStart = () => userEvent.click(screen.getByRole('button', { name: 'Start' }));

async function chooseGemsFlowZip() {
  const csv = 'Project ID,Project Name,Wishlist,Status,Unit\np1,Moon Fox,No,Started,cm';
  const zip = await new JSZip().file('projects.csv', csv).generateAsync({ type: 'uint8array' });
  await userEvent.upload(screen.getByLabelText('GemsFlow ZIP'), new File([zip], 'gemsflow.zip'), {
    applyAccept: false,
  });
}

async function prepareProgressPhoto() {
  Object.assign(HTMLImageElement.prototype, { decode: async () => {} });
  vi.spyOn(HTMLImageElement.prototype, 'naturalWidth', 'get').mockReturnValue(10);
  vi.spyOn(HTMLImageElement.prototype, 'naturalHeight', 'get').mockReturnValue(10);
  Object.assign(HTMLCanvasElement.prototype, {
    getContext: () => ({ fillRect() {}, drawImage() {} }),
    toDataURL: () => 'data:,',
    toBlob: (done: BlobCallback) => done(null),
  });
  await userEvent.click(screen.getByRole('button', { name: 'Import photos' }));
  await userEvent.upload(
    screen.getByLabelText('Choose progress photos', { selector: 'input' }),
    new File(['photo'], 'moon-fox.png', { type: 'image/png' })
  );
  await screen.findByRole('button', { name: 'Save 1 photo' });
}

const renderSignedIn = (flow: ReactNode) =>
  renderWithProviders(
    <AuthContext.Provider
      value={{
        user: { id: 'user-1', created: '', updated: '' },
        isAuthenticated: true,
        isLoading: false,
        initialCheckComplete: true,
        signOut: async () => ({ success: true, error: null }),
      }}
    >
      {flow}
    </AuthContext.Provider>
  );

it.each([
  ['a CSV import', <CsvImport />, clickStart, '/projects/'],
  ['a backup restore', <BackupRestore />, clickStart, '/archive/capabilities'],
  ['a backup export', <BackupExport />, clickStart, '/projects/'],
  ['a bulk photo import', <BulkPhotos />, clickStart, '/projects/'],
  [
    'a GemsFlow import',
    <GemsFlowImport accountId="user-1" disabled={false} onBusy={() => {}} />,
    chooseGemsFlowZip,
    '/projects/',
  ],
])('holds an automatic reload until %s ends', async (_name, flow, start, path) => {
  renderSignedIn(flow);
  await start();
  await waitFor(() => expect(requests.filter(url => url.includes(path))).not.toHaveLength(0));
  let reloads = 0;

  requestAutomaticReload(() => {
    reloads++;
  });
  expect(reloads).toBe(0);

  respond();
  await waitFor(() => expect(reloads).toBe(1));
});

it('holds an automatic reload until the progress photo import is closed', async () => {
  renderSignedIn(<ProgressPhotoImport disabled={false} kind="kit" parentId="project" notes={[]} />);
  await prepareProgressPhoto();
  let reloads = 0;

  requestAutomaticReload(() => {
    reloads++;
  });
  expect(reloads).toBe(0);

  await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
  await waitFor(() => expect(reloads).toBe(1));
});
