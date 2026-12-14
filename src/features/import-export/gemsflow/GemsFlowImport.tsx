import { useMemo, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { FileArchive } from 'lucide-react';
import { FormatChip } from '@/components/profile/data-tab/FormatChip';
import { ImportSourceCard } from '@/components/profile/data-tab/ImportSourceCard';
import { Button } from '@/components/ui/button';
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogAction,
  AlertDialogCancel,
} from '@/components/ui/alert-dialog';
import { queryKeys } from '@/hooks/queries/queryKeys';
import { createGemsFlowClient } from '@/services/pocketbase/gemsFlowClient';
import { AnalyticsEvent } from '@/services/analytics-events';
import {
  captureImportExportEvent,
  bucketFileSize,
  getImportExportStatus,
  getDurationMs,
} from '../importExportTelemetry';
import { GemsFlowReview } from './GemsFlowReview';
import { groupImports } from './history';
import { readGemsFlowExport, type GemsFlowExport } from './reader';
import { GemsFlowPhotoError } from './photos';
import { importGemsFlow, retryGemsFlowPhotos, undoGemsFlow } from './import';
import type { GemsFlowImportPlan, GemsFlowLibraryKit } from './match';

type Review = { file: File; data: GemsFlowExport; library: GemsFlowLibraryKit[] };
type Props = { accountId: string; disabled: boolean; onBusy: (busy: boolean) => void };

export default function GemsFlowImport({ accountId, disabled, onBusy }: Props) {
  const service = useMemo(() => createGemsFlowClient(accountId), [accountId]);
  const client = useQueryClient();
  const history = useQuery({
    queryKey: queryKeys.gemsFlowHistory(accountId),
    queryFn: async () => groupImports(await service.history()),
    retry: false,
  });
  const picker = useRef<HTMLInputElement>(null);
  const retryBatch = useRef<string | undefined>(undefined);
  const [review, setReview] = useState<Review>();
  const [confirm, setConfirm] = useState<string>();
  const [progress, setProgress] = useState('');
  const [result, setResult] = useState('');
  const [error, setError] = useState('');
  const busy = !!progress || disabled;

  function choose(batch?: string) {
    retryBatch.current = batch;
    picker.current?.click();
  }

  async function run(label: string, task: () => Promise<void>, writes: boolean) {
    if (busy) return;
    setError('');
    setResult('');
    setProgress(label);
    onBusy(true);
    try {
      await task();
    } catch (e) {
      setError(
        e instanceof GemsFlowPhotoError && e.code === 'changed'
          ? 'Choose the original ZIP for this import.'
          : writes
            ? 'Something went wrong. Check your import history before trying again.'
            : 'Couldn’t read the ZIP or load your library. Try again.'
      );
    } finally {
      if (writes) {
        setReview(undefined);
        await Promise.allSettled([
          history.refetch(),
          ...[
            queryKeys.projects,
            queryKeys.companies,
            queryKeys.artists,
            queryKeys.tags,
            queryKeys.progressNotes,
            queryKeys.notesFeed,
            queryKeys.stats,
          ].map(key => client.invalidateQueries({ queryKey: key.all })),
        ]);
      }
      setProgress('');
      onBusy(false);
    }
  }

  function select(file: File) {
    const batch = retryBatch.current;
    void run(
      batch ? 'Retrying photos…' : 'Reading ZIP…',
      async () => {
        const parsed = await readGemsFlowExport(file);
        if (!parsed.ok) {
          setError(
            parsed.error === 'too_large'
              ? 'This ZIP is too large.'
              : parsed.error === 'empty_export'
                ? 'No kits found in this export.'
                : 'Choose a GemsFlow collection ZIP.'
          );
          return;
        }
        const data = parsed.export;
        if (batch) {
          const { uploaded, pending } = await retryGemsFlowPhotos(
            service,
            batch,
            file,
            data.photos
          );
          setResult(`Photos added: ${uploaded}. Still pending: ${pending}.`);
          captureImportExportEvent(AnalyticsEvent.GEMSFLOW_RETRIED, {
            source: 'gemsflow',
            imported_photos: uploaded,
            errors: pending,
          });
        } else {
          const library = await service.library();
          setReview({ file, data, library });
          captureImportExportEvent(AnalyticsEvent.GEMSFLOW_REVIEWED, {
            source: 'gemsflow',
            records: data.kits.length,
            warnings: data.warnings.length,
            file_size_bucket: bucketFileSize(file.size),
          });
        }
      },
      !!batch
    );
  }

  function save(plan: GemsFlowImportPlan) {
    if (!review) return;
    void run(
      'Importing kits…',
      async () => {
        const startedAt = Date.now();
        captureImportExportEvent(AnalyticsEvent.IMPORT_STARTED, {
          source: 'gemsflow',
          records: plan.create.length + plan.fill.length,
          existing_records: plan.fill.length,
        });
        const r = await importGemsFlow(service, plan, review.file, (n, total) =>
          setProgress(`Importing kits… ${n} of ${total}`)
        );
        setResult(
          [
            `${r.created} new · ${r.filled} updated · ${r.uploaded} photos added`,
            r.pending && `Photos pending: ${r.pending}.`,
            r.already_imported && `Already imported: ${r.already_imported}.`,
            r.failed &&
              `Kits that couldn’t be imported: ${r.failed}. Select the ZIP again to review them.`,
          ]
            .filter(Boolean)
            .join(' ')
        );
        captureImportExportEvent(AnalyticsEvent.IMPORT_COMPLETED, {
          source: 'gemsflow',
          duration_ms: getDurationMs(startedAt),
          records: r.created + r.filled,
          status: getImportExportStatus({
            success: true,
            records: r.created + r.filled,
            errors: r.failed + r.pending,
          }),
          created_library_items: r.created,
          existing_records: r.filled,
          skipped: r.already_imported,
          errors: r.failed + r.pending,
          imported_photos: r.uploaded,
        });
      },
      true
    );
  }

  function undo(batch: string) {
    void run(
      'Undoing import…',
      async () => {
        const r = await undoGemsFlow(service, batch);
        setResult(
          `${r.removed} removed · ${r.restored} restored · ${r.kept} kept` +
            (r.failed ? ` Couldn’t undo changes to ${r.failed} kits.` : '')
        );
        captureImportExportEvent(AnalyticsEvent.GEMSFLOW_UNDONE, {
          source: 'gemsflow',
          records: r.removed + r.restored,
          skipped: r.kept,
          errors: r.failed,
        });
      },
      true
    );
  }

  return (
    <ImportSourceCard
      icon={FileArchive}
      title="GemsFlow"
      className="max-[400px]:px-3"
      formats={<FormatChip>ZIP</FormatChip>}
      step={result || (progress && review) ? 3 : review ? 2 : 1}
    >
      <input
        ref={picker}
        type="file"
        hidden
        aria-label="GemsFlow ZIP"
        accept=".zip,application/zip"
        onChange={e => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (file) select(file);
        }}
      />
      {error && <p role="alert">{error}</p>}
      {progress && <p role="status">{progress}</p>}
      {result && <p role="status">{result}</p>}
      {!progress &&
        (review ? (
          <GemsFlowReview
            accountId={accountId}
            data={review.data}
            library={review.library}
            busy={busy}
            onBack={() => setReview(undefined)}
            onImport={save}
          />
        ) : (
          <>
            <Button type="button" disabled={busy} onClick={() => choose()}>
              Choose GemsFlow ZIP
            </Button>
            {history.isError && (
              <p role="alert">
                Couldn’t load import history.{' '}
                <Button type="button" variant="link" onClick={() => void history.refetch()}>
                  Try again
                </Button>
              </p>
            )}
            {!!history.data?.length && (
              <section>
                <h4 className="font-semibold">Import history</h4>
                {history.data.map(row => (
                  <div
                    key={row.batch}
                    className="border-border mt-2 flex flex-wrap items-center gap-2 border-t pt-2"
                  >
                    <span className="mr-auto text-sm">
                      {new Date(row.created.replace(' ', 'T')).toLocaleString()} · {row.kits}{' '}
                      {row.kits === 1 ? 'kit' : 'kits'}
                    </span>
                    {row.pending > 0 && (
                      <Button
                        type="button"
                        variant="outline"
                        disabled={busy}
                        onClick={() => choose(row.batch)}
                      >
                        Retry photos ({row.pending})
                      </Button>
                    )}
                    <Button
                      type="button"
                      variant="outline"
                      disabled={busy}
                      onClick={() => setConfirm(row.batch)}
                    >
                      Undo this import
                    </Button>
                  </div>
                ))}
              </section>
            )}
          </>
        ))}
      <AlertDialog
        open={!!confirm}
        onOpenChange={open => {
          if (!open) setConfirm(undefined);
        }}
      >
        <AlertDialogContent>
          <AlertDialogTitle>Undo this import?</AlertDialogTitle>
          <AlertDialogDescription>
            New kits will be removed and matches restored. Kits you’ve edited since importing will
            stay as they are. Companies, artists and tags will stay in your lists.
          </AlertDialogDescription>
          <AlertDialogFooter>
            <AlertDialogCancel type="button">Cancel</AlertDialogCancel>
            <AlertDialogAction
              type="button"
              onClick={() => {
                if (confirm) undo(confirm);
              }}
            >
              Undo import
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </ImportSourceCard>
  );
}
