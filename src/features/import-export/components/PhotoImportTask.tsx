import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, Check, FileArchive, ImagePlus, UploadCloud } from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Progress } from '@/components/ui/progress';
import type { useBulkPhotoImport } from '@/hooks/useBulkPhotoImport';
import type {
  BulkPhotoImportResult,
  BulkPhotoReviewRow,
  BulkPhotoTargetType,
} from '@/features/import-export/bulk-photos/types';
import {
  kindForTargetType,
  type BulkPhotoTargetKind,
} from '@/features/import-export/bulk-photos/targetKinds';
import { CountGrid } from './CountGrid';
import { pluralize, touchActionClass } from './importDisplay';

const targetTypeLabels: Record<BulkPhotoTargetType, string> = {
  'project-cover': 'Diamond project cover',
  'project-progress-note': 'Diamond progress note',
  'coloring-book-cover': 'Coloring book cover',
  'coloring-page-photo': 'Coloring page gallery photo',
  'coloring-page-progress-note': 'Coloring page progress note',
};

type BulkPhotoImportState = ReturnType<typeof useBulkPhotoImport>;

interface BulkTargetOption {
  id: string;
  label: string;
  hasCover: boolean;
}

function disambiguateTargetLabels(options: BulkTargetOption[]): BulkTargetOption[] {
  const labelCounts = new Map<string, number>();
  for (const option of options) {
    labelCounts.set(option.label, (labelCounts.get(option.label) ?? 0) + 1);
  }

  const usedLabels = new Set(labelCounts.keys());
  return options.map(option => {
    if ((labelCounts.get(option.label) ?? 0) <= 1) return option;

    let label = option.label;
    do {
      label = `${label} (ID: ${option.id})`;
    } while (usedLabels.has(label));
    usedLabels.add(label);
    return { ...option, label };
  });
}

function isImportableBulkRow(row: BulkPhotoReviewRow): boolean {
  return Boolean(row.confirmed && !row.excluded && row.targetId && row.targetType);
}

function PhotoThumbnail({ file }: { file: File }) {
  const [url, setUrl] = useState('');

  useEffect(() => {
    const nextUrl = URL.createObjectURL(file);
    setUrl(nextUrl);
    return () => URL.revokeObjectURL(nextUrl);
  }, [file]);

  if (!url) return <span className="bg-muted size-14 rounded-md" />;

  return <img src={url} alt="" className="bg-muted size-14 rounded-md object-cover" />;
}

function BulkPhotoSummary({ rows }: { rows: BulkPhotoReviewRow[] }) {
  const includedCount = rows.filter(isImportableBulkRow).length;
  const unmatchedCount = rows.filter(row => row.confidence === 'unmatched').length;
  const coverOverwriteBlockedCount = rows.filter(
    row => row.skipReasonCode === 'existing-cover'
  ).length;
  const skippedCount = rows.length - includedCount;

  return (
    <CountGrid
      items={[
        { label: 'Total images', value: rows.length },
        { label: 'Included', value: includedCount },
        { label: 'Skipped', value: skippedCount },
        { label: 'Unmatched', value: unmatchedCount },
        { label: 'Cover overwrite blocked', value: coverOverwriteBlockedCount },
      ]}
    />
  );
}

function BulkPhotoResultPanel({ result }: { result: BulkPhotoImportResult }) {
  return (
    <Alert
      variant={result.failedCount > 0 ? 'destructive' : 'default'}
      role="group"
      aria-label="Photo import result"
    >
      {result.failedCount > 0 ? <AlertCircle className="size-4" /> : <Check className="size-4" />}
      <AlertTitle>Bulk photo result</AlertTitle>
      <AlertDescription className="space-y-4">
        <p>
          {result.importedCount} imported, {result.skippedCount} skipped, {result.failedCount}{' '}
          failed, {result.createdProgressNoteCount} progress notes created,{' '}
          {pluralize(result.overwriteCount, 'overwrite')}.
        </p>
        <CountGrid
          items={[
            { label: 'Imported', value: result.importedCount },
            { label: 'Skipped', value: result.skippedCount },
            { label: 'Failed', value: result.failedCount },
            {
              label: 'Progress notes created',
              value: result.createdProgressNoteCount,
            },
            { label: 'Overwrites', value: result.overwriteCount },
          ]}
        />
        {result.errors.length > 0 && (
          <div>
            <p className="font-medium">First errors</p>
            <ul className="mt-2 list-disc space-y-1 pl-5">
              {result.errors.slice(0, 4).map(error => (
                <li key={`${error.path}-${error.message}`}>
                  {error.path}: {error.message}
                </li>
              ))}
            </ul>
          </div>
        )}
      </AlertDescription>
    </Alert>
  );
}

function reviewOptions(options: BulkTargetOption[]) {
  const records = disambiguateTargetLabels(options);
  return {
    byId: new Map(records.map(option => [option.id, option])),
    elements: records.map(option => (
      <option key={option.id} value={option.id}>
        {option.label}
      </option>
    )),
  };
}

interface ReviewControls {
  targetOptions: Record<BulkPhotoTargetKind, ReturnType<typeof reviewOptions>>;
  updateRow: BulkPhotoImportState['updateRow'];
}

interface ReviewRowProps extends ReviewControls {
  row: BulkPhotoReviewRow;
}

interface ReviewListProps extends ReviewControls {
  rows: BulkPhotoReviewRow[];
}

const BulkPhotoReviewFields = React.memo(function BulkPhotoReviewFields({
  row,
  targetOptions,
  updateRow,
  idPrefix,
}: ReviewRowProps & { idPrefix: string }) {
  const targetTypeId = `${idPrefix}-target-type`;
  const targetRecordId = `${idPrefix}-target-record`;
  const includeId = `${idPrefix}-include`;
  const targets = row.targetType ? targetOptions[kindForTargetType(row.targetType)] : undefined;

  return (
    <>
      <div className="space-y-1">
        <label htmlFor={targetTypeId} className="text-sm font-medium">
          Target type
        </label>
        <select
          id={targetTypeId}
          className="border-input bg-background h-11 w-full rounded-md border px-3 text-sm"
          value={row.targetType ?? ''}
          onChange={event => {
            const targetType = event.target.value
              ? (event.target.value as BulkPhotoTargetType)
              : undefined;
            const sameKind =
              targetType &&
              row.targetType &&
              kindForTargetType(targetType) === kindForTargetType(row.targetType);
            const option = sameKind && row.targetId ? targets?.byId.get(row.targetId) : undefined;
            const coverBlocked = Boolean(option?.hasCover && targetType?.endsWith('-cover'));
            updateRow(row.id, {
              targetType,
              targetId: option?.id,
              targetLabel: option?.label,
              confirmed: Boolean(option && !coverBlocked),
              excluded: !option || coverBlocked,
              overwrite: false,
              skipReasonCode: coverBlocked ? 'existing-cover' : undefined,
              skipReason: coverBlocked
                ? 'Existing cover will not be overwritten unless you opt in.'
                : undefined,
            });
          }}
        >
          <option value="">Unmatched</option>
          {Object.entries(targetTypeLabels).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </div>
      <div className="space-y-1">
        <label htmlFor={targetRecordId} className="text-sm font-medium">
          Target record
        </label>
        <select
          id={targetRecordId}
          className="border-input bg-background h-11 w-full rounded-md border px-3 text-sm"
          value={row.targetId ?? ''}
          disabled={!row.targetType}
          onChange={event => {
            const targetId = event.target.value;
            const option = targets?.byId.get(targetId);
            const coverBlocked = Boolean(option?.hasCover && row.targetType?.endsWith('-cover'));
            updateRow(row.id, {
              targetId: option?.id,
              targetLabel: option?.label,
              confirmed: Boolean(option && !coverBlocked),
              excluded: !option || coverBlocked,
              overwrite: false,
              skipReasonCode: coverBlocked ? 'existing-cover' : undefined,
              skipReason: coverBlocked
                ? 'Existing cover will not be overwritten unless you opt in.'
                : undefined,
            });
          }}
        >
          <option value="">Choose target</option>
          {targets?.elements}
        </select>
      </div>
      <label htmlFor={includeId} className="flex min-h-11 items-center gap-3 text-sm font-medium">
        <Checkbox
          id={includeId}
          disabled={row.skipReasonCode === 'existing-cover'}
          checked={row.confirmed && !row.excluded}
          onCheckedChange={checked =>
            updateRow(row.id, {
              confirmed: checked === true,
              excluded: checked !== true,
            })
          }
          aria-label={`Include ${row.file.name}`}
        />
        Include
      </label>
    </>
  );
});

function BulkPhotoReviewTableRow({ row, targetOptions, updateRow }: ReviewRowProps) {
  return (
    <tr className="border-border border-t align-top">
      <td className="p-3">
        <div className="flex items-start gap-3">
          <PhotoThumbnail file={row.file} />
          <div>
            <p className="font-medium">{row.file.name}</p>
            <p className="text-muted-foreground max-w-[240px] truncate text-xs">{row.reason}</p>
            {row.skipReason && (
              <p className="text-muted-foreground mt-1 text-xs">{row.skipReason}</p>
            )}
          </div>
        </div>
      </td>
      <td className="p-3">
        <div className="w-56 space-y-2">
          <BulkPhotoReviewFields
            row={row}
            targetOptions={targetOptions}
            updateRow={updateRow}
            idPrefix={`bulk-table-${row.id}`}
          />
        </div>
      </td>
      <td className="p-3 capitalize">{row.confidence}</td>
      <td className="p-3">
        <span className="text-muted-foreground text-xs">
          {isImportableBulkRow(row) ? 'Included' : 'Skipped'}
        </span>
      </td>
    </tr>
  );
}

function BulkPhotoReviewCards({ rows, targetOptions, updateRow }: ReviewListProps) {
  return (
    <div className="space-y-3 md:hidden">
      {rows.map(row => (
        <article key={row.id} className="border-border bg-muted rounded-lg border p-3">
          <div className="flex gap-3">
            <PhotoThumbnail file={row.file} />
            <div className="min-w-0 flex-1">
              <p className="truncate font-medium">{row.file.name}</p>
              <p className="text-muted-foreground mt-1 text-xs capitalize">
                {row.confidence === 'unmatched' ? 'Unmatched' : `${row.confidence} confidence`}
              </p>
              <p className="text-muted-foreground mt-1 text-sm">{row.reason}</p>
              {row.skipReason && (
                <p className="text-muted-foreground mt-1 text-sm">{row.skipReason}</p>
              )}
            </div>
          </div>
          <div className="mt-4 space-y-3">
            <BulkPhotoReviewFields
              row={row}
              targetOptions={targetOptions}
              updateRow={updateRow}
              idPrefix={`bulk-card-${row.id}`}
            />
          </div>
        </article>
      ))}
    </div>
  );
}

function BulkPhotoReviewTableDesktop({ rows, targetOptions, updateRow }: ReviewListProps) {
  return (
    <div className="border-border hidden overflow-x-auto rounded-lg border md:block">
      <table className="w-full min-w-[760px] text-sm">
        <thead className="bg-muted text-muted-foreground">
          <tr>
            <th className="p-3 text-left font-medium">File</th>
            <th className="p-3 text-left font-medium">Review</th>
            <th className="p-3 text-left font-medium">Confidence</th>
            <th className="p-3 text-left font-medium">Status</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(row => (
            <BulkPhotoReviewTableRow
              key={row.id}
              row={row}
              targetOptions={targetOptions}
              updateRow={updateRow}
            />
          ))}
        </tbody>
      </table>
    </div>
  );
}

const DESKTOP_QUERY = '(min-width: 48rem)';

function subscribeToDesktop(onChange: () => void) {
  const query = window.matchMedia(DESKTOP_QUERY);
  query.addEventListener('change', onChange);
  return () => query.removeEventListener('change', onChange);
}

function BulkPhotoReview(props: ReviewListProps) {
  const desktop = React.useSyncExternalStore(
    subscribeToDesktop,
    () => window.matchMedia(DESKTOP_QUERY).matches,
    () => false
  );
  return desktop ? <BulkPhotoReviewTableDesktop {...props} /> : <BulkPhotoReviewCards {...props} />;
}

export function PhotoImportTask({
  bulkPhotoImport,
  showProgress,
  disabled,
}: {
  bulkPhotoImport: BulkPhotoImportState;
  showProgress: boolean;
  disabled: boolean;
}) {
  const bulkZipInputRef = useRef<HTMLInputElement>(null);
  const bulkFolderInputRef = useRef<HTMLInputElement>(null);
  const targetOptions = useMemo(() => {
    if (!bulkPhotoImport.library) return null;
    const projectOptions = bulkPhotoImport.library.diamondProjects.map(project => ({
      id: project.id,
      label: project.title,
      hasCover: Boolean(project.imageUrl),
    }));
    const bookOptions = bulkPhotoImport.library.coloringBooks.map(book => ({
      id: book.id,
      label: book.title,
      hasCover: Boolean(book.coverImage),
    }));
    const pageOptions = bulkPhotoImport.library.coloringPages.map(page => ({
      id: page.id,
      label: `${page.bookTitle ?? 'Coloring book'}, page ${page.pageNumber}`,
      hasCover: false,
    }));
    return {
      project: reviewOptions(projectOptions),
      'coloring-book': reviewOptions(bookOptions),
      'coloring-page': reviewOptions(pageOptions),
    };
  }, [bulkPhotoImport.library]);

  const handleBulkZipChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) await bulkPhotoImport.analyzeZipFile(file);
  };

  const handleBulkFolderChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = event.target.files;
    if (files?.length) await bulkPhotoImport.analyzeFileList(files);
  };

  const { updateRow } = bulkPhotoImport;

  const confirmOverwriteCovers = () => {
    bulkPhotoImport.rows.forEach(row => {
      if (row.skipReasonCode === 'existing-cover' && row.targetType && row.targetId) {
        updateRow(row.id, {
          confirmed: true,
          excluded: false,
          overwrite: true,
          skipReasonCode: undefined,
          skipReason: undefined,
        });
      }
    });
  };

  const hasConfirmedBulkRows = bulkPhotoImport.rows.some(isImportableBulkRow);

  return (
    <>
      <input
        ref={bulkZipInputRef}
        aria-label="Bulk photo ZIP file"
        type="file"
        accept=".zip,application/zip"
        className="sr-only"
        onChange={handleBulkZipChange}
      />
      <input
        ref={bulkFolderInputRef}
        aria-label="Bulk photo folder"
        type="file"
        className="sr-only"
        multiple
        onChange={handleBulkFolderChange}
        {...{ webkitdirectory: '' }}
      />
      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap">
        <Button
          type="button"
          variant="glass"
          className={touchActionClass}
          onClick={() => bulkZipInputRef.current?.click()}
          disabled={disabled || bulkPhotoImport.loading}
        >
          <FileArchive className="mr-2 size-4" />
          Select photo ZIP
        </Button>
        <Button
          type="button"
          variant="glass"
          className={touchActionClass}
          onClick={() => bulkFolderInputRef.current?.click()}
          disabled={disabled || bulkPhotoImport.loading}
        >
          <ImagePlus className="mr-2 size-4" />
          Select folder
        </Button>
        <Button
          type="button"
          className={touchActionClass}
          onClick={bulkPhotoImport.importConfirmed}
          disabled={disabled || !hasConfirmedBulkRows || bulkPhotoImport.loading}
        >
          <UploadCloud className="mr-2 size-4" />
          Import confirmed photos
        </Button>
      </div>

      {showProgress && (
        <div className="space-y-2">
          <Progress
            value={35}
            className="h-2"
            aria-label="Importing photos"
            aria-valuetext="Working"
          />
          <output
            className="text-muted-foreground block text-sm"
            aria-live="polite"
            aria-atomic="true"
          >
            Working
          </output>
        </div>
      )}

      {targetOptions && bulkPhotoImport.rows.length > 0 && (
        <div className="space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <p className="text-sm font-medium">
              {pluralize(bulkPhotoImport.rows.length, 'photo')} ready for review
            </p>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className={touchActionClass}
              onClick={confirmOverwriteCovers}
            >
              Allow existing cover overwrites
            </Button>
          </div>
          <BulkPhotoSummary rows={bulkPhotoImport.rows} />
          <BulkPhotoReview
            rows={bulkPhotoImport.rows}
            targetOptions={targetOptions}
            updateRow={updateRow}
          />
        </div>
      )}

      {bulkPhotoImport.lastResult && <BulkPhotoResultPanel result={bulkPhotoImport.lastResult} />}
    </>
  );
}
