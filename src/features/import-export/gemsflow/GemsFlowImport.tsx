import { useId, useMemo, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Progress } from '@/components/ui/progress';
import { buttonVariants } from '@/components/ui/variants';
import { FileArchive } from 'lucide-react';
import { GemsFlowBetaBadge } from '@/components/profile/data-tab/GemsFlowBetaBadge';
import { FormatChip } from '@/components/profile/data-tab/FormatChip';
import { ImportSourceCard } from '@/components/profile/data-tab/ImportSourceCard';
import { DetailSheet } from '@/components/shared/DetailSheet';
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
import { useAutomaticReloadBlocker } from '@/utils/pwa/automaticReload';
import { AnalyticsEvent } from '@/services/analytics-events';
import {
  captureImportExportEvent,
  bucketFileSize,
  getImportExportStatus,
  getDurationMs,
} from '../importExportTelemetry';
import { GemsFlowReview } from './GemsFlowReview';
import { drillLists } from '@/lib/drillLists';
import { listColors } from '@/services/pocketbase/drillLists.service';
import { newListEntries } from './listEntries';
import { groupImports, quantity, undoSummary } from './history';
import { readGemsFlowExport, type GemsFlowExport } from './reader';
import { GemsFlowPhotoError } from './photos';
import { importGemsFlow, retryGemsFlowPhotos, undoGemsFlow } from './import';
import type { GemsFlowImportPlan, GemsFlowLibraryKit } from './match';

type ImportProgress = { completed: number; total: number; kitsOnly: boolean };

function focusResult(target: HTMLElement | null) {
  target?.focus({ preventScroll: true });
  target?.scrollIntoView({ block: 'center' });
}

function ImportProgressView({ completed, total, kitsOnly }: ImportProgress) {
  const unit = kitsOnly ? 'kit' : 'item';
  const percent = Math.floor((100 * completed) / total);
  const label = kitsOnly ? 'Importing kits' : 'Importing items';
  return (
    <div className="space-y-3">
      <Progress className="h-2.5" aria-label={label} value={percent} />
      <div role="status" className="flex justify-between tabular-nums">
        <strong>
          {completed} of {quantity(total, unit)}
        </strong>
        <span>{percent}%</span>
      </div>
      <p className="text-muted-foreground text-sm">Keep this tab open until the import finishes.</p>
    </div>
  );
}

type Review = { file: File; data: GemsFlowExport; library: GemsFlowLibraryKit[] };
const BUSY = 'You already have another import running.';
const TRY_LATER = ` ${BUSY} When it finishes, try again.`;
type Props = { accountId: string; disabled: boolean; onBusy: (busy: boolean) => void };

export default function GemsFlowImport({ accountId, disabled, onBusy }: Props) {
  const focusTarget = useId();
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
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [confirm, setConfirm] = useState<ReturnType<typeof groupImports>[number]>();
  const [completion, setCompletion] = useState<'kits' | 'lists'>();
  const showLibrary = completion === 'kits';
  const [progress, setProgress] = useState('');
  const [sheetProgress, setSheetProgress] = useState<ImportProgress>();
  const [result, setResult] = useState<string | { title: string; message: string }>('');
  const [error, setError] = useState('');
  const busy = !!progress || disabled;
  useAutomaticReloadBlocker(!!progress);

  function choose(batch?: string) {
    retryBatch.current = batch;
    picker.current?.click();
  }

  async function run(label: string, task: () => Promise<void>, writes: boolean) {
    if (busy) return;
    setError('');
    setResult('');
    setCompletion(undefined);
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
        await Promise.allSettled([
          history.refetch(),
          ...drillLists.map(({ collection }) =>
            client.invalidateQueries({ queryKey: queryKeys.drillList(accountId, collection) })
          ),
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
      if (writes) setReview(undefined);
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
                ? 'No kits or list entries found in this export.'
                : 'Choose a GemsFlow collection ZIP.'
          );
          return;
        }
        const data = parsed.export;
        if (batch) {
          const { uploaded, pending, busy } = await retryGemsFlowPhotos(
            service,
            batch,
            file,
            data.photos
          );
          setResult(
            `Photos added: ${uploaded}. Still pending: ${pending}.` + (busy ? TRY_LATER : '')
          );
          captureImportExportEvent(AnalyticsEvent.GEMSFLOW_RETRIED, {
            source: 'gemsflow',
            imported_photos: uploaded,
            errors: pending,
          });
        } else {
          const library = await service.library();
          const stock =
            data.drillStock.length && drillLists.some(l => l.collection === 'spare_drills');
          const colors =
            data.customColors.length && drillLists.some(l => l.collection === 'custom_colors');
          const seen = new Set(
            stock || colors ? (await service.history()).map(row => row.source) : []
          );
          const drillStock = stock
            ? newListEntries(data.drillStock, await listColors(accountId, 'spare_drills'), seen)
            : [];
          const customColors = colors
            ? newListEntries(data.customColors, await listColors(accountId, 'custom_colors'), seen)
            : [];
          service.checkAccount();
          if (!data.kits.length && !drillStock.length && !customColors.length) {
            setResult('Nothing new to import.');
            return;
          }
          setSheetProgress(undefined);
          setReview({ file, data: { ...data, drillStock, customColors }, library });
          captureImportExportEvent(AnalyticsEvent.GEMSFLOW_REVIEWED, {
            source: 'gemsflow',
            records: data.kits.length + drillStock.length + customColors.length,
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
    const total = plan.create.length + plan.fill.length + (plan.lists?.length ?? 0);
    const kitsOnly = !plan.lists?.length;
    void run(
      'Importing…',
      async () => {
        setSheetProgress({ completed: 0, total, kitsOnly });
        const startedAt = Date.now();
        captureImportExportEvent(AnalyticsEvent.IMPORT_STARTED, {
          source: 'gemsflow',
          records: total,
          existing_records: plan.fill.length,
        });
        const r = await importGemsFlow(service, plan, review.file, (n, total) =>
          setSheetProgress({ completed: n, total, kitsOnly })
        );
        const errors = r.failed + r.pending + r.listFailed + r.notImported;
        const success = !errors && !r.busy && !r.already_imported;
        if (success) setCompletion(r.created + r.filled ? 'kits' : 'lists');
        const sessions = Array.from(plan.related.values()).reduce(
          (sum, group) => sum + group.timeEntries.length,
          0
        );
        const nextSteps =
          r.busy &&
          [r.notImported && 'select the ZIP again', r.pending && 'choose Retry photos']
            .filter(Boolean)
            .join(' and ');
        setResult(
          [
            success && r.created > 0 && !r.filled
              ? `${quantity(r.created, 'kit')}, ${quantity(r.uploaded, 'photo')} and ${quantity(sessions, 'session')} added.`
              : plan.create.length + plan.fill.length > 0 &&
                `${r.created} new, ${r.filled} updated, ${r.uploaded} photos added.`,
            r.stock && `Spare drill entries added: ${r.stock}.`,
            r.colors && `Custom colors added: ${r.colors}.`,
            r.listFailed && `List entries that couldn’t be imported: ${r.listFailed}.`,
            r.pending && `Photos pending: ${r.pending}.`,
            r.already_imported && `Already imported: ${r.already_imported}.`,
            r.failed &&
              `Kits that couldn’t be imported: ${r.failed}. Select the ZIP again to review them.`,
            r.busy && BUSY,
            r.notImported && `Not imported yet: ${r.notImported}.`,
            nextSteps && `When it finishes, ${nextSteps}.`,
          ]
            .filter(Boolean)
            .join(' ')
        );
        captureImportExportEvent(AnalyticsEvent.IMPORT_COMPLETED, {
          source: 'gemsflow',
          duration_ms: getDurationMs(startedAt),
          records: r.created + r.filled + r.stock + r.colors,
          status: getImportExportStatus({
            success: true,
            records: r.created + r.filled + r.stock + r.colors,
            errors,
          }),
          created_library_items: r.created,
          spare_drills: r.stock,
          custom_colors: r.colors,
          existing_records: r.filled,
          skipped: r.already_imported,
          errors,
          imported_photos: r.uploaded,
        });
      },
      true
    );
  }

  function undo(row: NonNullable<typeof confirm>) {
    void run(
      'Undoing import…',
      async () => {
        const r = await undoGemsFlow(service, row.batch);
        const summary = undoSummary(r, !row.stock && !row.colors);
        if (r.failed || r.busy) {
          setResult(
            [
              summary,
              r.failed && `Couldn’t undo changes to ${quantity(r.failed, 'item')}.`,
              r.busy && TRY_LATER.trim(),
            ]
              .filter(Boolean)
              .join(' ')
          );
        } else if (summary) {
          setResult({ title: 'Import undone', message: summary });
        } else {
          setResult('Nothing left to undo.');
        }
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
      description={
        !review && !result && !progress
          ? 'Organized Glitter can handle GemsFlow exports with or without photos. Please upload the exported zip file from GemsFlow without unzipping it first.'
          : undefined
      }
      className="max-[400px]:p-3 max-[400px]:[&>div]:mt-3 max-[400px]:[&>header]:gap-2 max-[400px]:[&>header>p]:leading-5"
      formats={
        <>
          <FormatChip>ZIP</FormatChip>
          <GemsFlowBetaBadge />
        </>
      }
      step={review && sheetProgress ? 3 : completion ? 'complete' : review ? 2 : 1}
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
      {error && (
        <p id={focusTarget} tabIndex={-1} role="alert">
          {error}
        </p>
      )}
      {progress && !review ? (
        <p role="status">{progress}</p>
      ) : (
        !progress &&
        result && (
          <div
            ref={completion ? undefined : focusResult}
            id={focusTarget}
            tabIndex={-1}
            role="status"
            className="space-y-2"
          >
            {completion && <h4 className="text-lg font-semibold">Import complete</h4>}
            {typeof result === 'string' ? (
              <p>{result}</p>
            ) : (
              <>
                <h4 className="text-lg font-semibold">{result.title}</h4>
                <p>{result.message}</p>
              </>
            )}
          </div>
        )
      )}
      <DetailSheet
        open={!!review}
        onOpenChange={open => {
          if (!open) setReview(undefined);
        }}
        onCloseAutoFocus={event => {
          const target = document.getElementById(focusTarget);
          if (target) {
            event.preventDefault();
            target.focus();
          }
        }}
        title={
          sheetProgress
            ? sheetProgress.kitsOnly
              ? 'Importing kits'
              : 'Importing items'
            : 'Review import'
        }
        description={
          sheetProgress
            ? 'Keep this tab open until the import finishes.'
            : 'Choose which GemsFlow kits and list entries to import.'
        }
        dismissible={!sheetProgress}
        showCloseButton={!sheetProgress}
        fill
        wide
      >
        {sheetProgress ? (
          <ImportProgressView {...sheetProgress} />
        ) : (
          review && (
            <GemsFlowReview
              accountId={accountId}
              data={review.data}
              library={review.library}
              busy={busy}
              onBack={() => setReview(undefined)}
              onImport={save}
            />
          )
        )}
      </DetailSheet>
      {!progress && !review && (
        <>
          {showLibrary && (
            <Button asChild className="min-h-11 w-full sm:w-auto">
              <Link to="/dashboard">View my Library</Link>
            </Button>
          )}
          <Button
            variant={showLibrary ? 'link' : 'default'}
            id={result || error ? undefined : focusTarget}
            type="button"
            disabled={busy}
            onClick={() => choose()}
          >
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
                    {new Date(row.created.replace(' ', 'T')).toLocaleString(undefined, {
                      dateStyle: 'medium',
                      timeStyle: 'short',
                    })}
                    <span className="text-muted-foreground block">
                      {[
                        row.kits > 0 && `${row.kits} ${row.kits === 1 ? 'kit' : 'kits'}`,
                        row.stock && `Spare drills: ${row.stock}`,
                        row.colors && `Custom colors: ${row.colors}`,
                      ]
                        .filter(Boolean)
                        .join(', ')}
                    </span>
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
                    onClick={() => {
                      setConfirm(row);
                      setConfirmOpen(true);
                    }}
                  >
                    Undo this import
                  </Button>
                </div>
              ))}
            </section>
          )}
        </>
      )}
      <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogTitle>
            Undo the import of{' '}
            {[
              confirm?.kits && `${confirm.kits} ${confirm.kits === 1 ? 'kit' : 'kits'}`,
              confirm?.stock &&
                `${confirm.stock} spare drill ${confirm.stock === 1 ? 'entry' : 'entries'}`,
              confirm?.colors &&
                `${confirm.colors} custom ${confirm.colors === 1 ? 'color' : 'colors'}`,
            ]
              .filter(Boolean)
              .join(', ')}
            ?
          </AlertDialogTitle>
          <AlertDialogDescription>
            {!!confirm?.kits && (
              <span className="block">
                We’ll remove new kits and restore kits you already had. Any you’ve edited since
                importing will stay as they are.
              </span>
            )}
            {!!(confirm?.stock || confirm?.colors) && (
              <span className="block">We’ll remove list entries you haven’t edited.</span>
            )}
            {!!confirm?.kits && (
              <span className="mt-3 block">
                Companies, artists and tags will stay in your lists.
              </span>
            )}
          </AlertDialogDescription>
          <AlertDialogFooter>
            <AlertDialogCancel type="button">Cancel</AlertDialogCancel>
            <AlertDialogAction
              className={buttonVariants({ variant: 'destructive' })}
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
