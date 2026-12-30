import { ColoringCsvImport } from './ColoringCsvImport';
import { betaFeature } from '@/lib/releaseFeatures';
import React, { useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  Download,
  FileArchive,
  FileInput,
  FileSpreadsheet,
  FileText,
  Images,
  UploadCloud,
} from 'lucide-react';

import { DataRegionPanel } from '@/components/profile/data-tab/DataRegionPanel';
import { MultipartRestorePanel } from '@/features/import-export/components/ArchiveRestoreSelection';
import { FormatChip } from '@/components/profile/data-tab/FormatChip';
import { ImportSourceCard } from '@/components/profile/data-tab/ImportSourceCard';
import type { ImportStep } from '@/components/profile/data-tab/ImportStepRail';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { useMetadata } from '@/contexts/MetadataContext';
import {
  COLLECTION_ARCHIVE_SCHEMA_VERSION,
  CRAFTING_ARCHIVE_SCHEMA_VERSION,
  TAG_ARCHIVE_SCHEMA_VERSION,
} from '@/features/import-export/archive/archiveManifestJson';
import type {
  ArchiveWarning,
  ArchiveImportResult,
  ArchiveExportResult,
} from '@/features/import-export/archive/types';
import { parseDacCsvFile, type DacCsvPreview } from '@/features/import-export/csv/dacImport';
import { useBulkPhotoImport } from '@/hooks/useBulkPhotoImport';
import { useDataArchiveExport } from '@/hooks/useDataArchiveExport';
import { useDataArchiveImport } from '@/hooks/useDataArchiveImport';
import { useLibraryCsvExport, type LibraryCsvExportTarget } from '@/hooks/useLibraryCsvExport';
import { useProjectImport } from '@/hooks/useProjectImport';
import { AnalyticsEvent } from '@/services/analytics-events';
import {
  bucketFileSize,
  captureImportExportEvent,
  captureImportExportException,
  getImportExportStatus,
} from '@/features/import-export/importExportTelemetry';
import { downloadCSVTemplate } from '@/utils/csv/csvTemplateGenerator';

import { CountGrid } from './CountGrid';
import { ArchiveCollectionReview } from './ArchiveCollectionReview';
import { pluralize, touchActionClass } from './importDisplay';
import { PhotoImportTask } from './PhotoImportTask';

type FileInputKind = 'organizedCsv' | 'dacCsv';
type ProjectImportMode = 'organized-csv' | 'dac';
type ProjectImportStats = ReturnType<typeof useProjectImport>['importStats'];
interface DataImportExportState {
  organizedCsvFile: File | null;
  dacCsvFile: File | null;
  dacPreview: DacCsvPreview | null;
  archiveFiles: File[];
  selectedArchiveFiles: File[];
  projectImportResultMode: ProjectImportMode | null;
}

const GemsFlowImport = import.meta.env.OG_BETA_FEATURES
  ? React.lazy(() => import('../gemsflow/GemsFlowImport'))
  : null;

interface DataImportExportSectionsProps {
  accountId?: string;
  disabled?: boolean;
}

function formatFileSize(size: number): string {
  return size > 1024 * 1024
    ? `${(size / (1024 * 1024)).toFixed(2)} MB`
    : `${(size / 1024).toFixed(2)} KB`;
}

function archiveWarningKey(warning: ArchiveWarning): string {
  return [warning.code, warning.path, warning.recordRef, warning.message].filter(Boolean).join(':');
}

function ArchiveWarnings({ warnings }: { warnings: ArchiveWarning[] }) {
  if (!warnings.length) return null;
  return (
    <details className="text-muted-foreground">
      <summary className="text-foreground cursor-pointer font-medium">Warning details</summary>
      <ul className="mt-2 list-disc space-y-1 pl-5">
        {warnings.map(warning => (
          <li key={archiveWarningKey(warning)}>
            {warning.message}
            {warning.path ? ` (${warning.path})` : ''}
          </li>
        ))}
      </ul>
    </details>
  );
}

function SelectedFileSummary({ file, label = 'Selected' }: { file: File; label?: string }) {
  return (
    <div className="border-border bg-muted rounded-lg border p-3 text-sm">
      <p className="font-medium">{file.name}</p>
      <p className="text-muted-foreground mt-1">
        {label} file, {formatFileSize(file.size)}
      </p>
    </div>
  );
}

function ArchiveResultAlert({ result }: { result: ArchiveExportResult }) {
  const hasWarnings = result.warningCount > 0;

  if (!result.success) {
    return (
      <Alert variant="destructive">
        <AlertCircle className="size-4" />
        <AlertTitle>Archive export failed</AlertTitle>
        <AlertDescription>{result.error ?? 'The archive could not be exported.'}</AlertDescription>
      </Alert>
    );
  }

  return (
    <Alert>
      {hasWarnings ? <AlertCircle className="size-4" /> : <Check className="size-4" />}
      <AlertTitle>{hasWarnings ? 'Archive exported with warnings' : 'Archive exported'}</AlertTitle>
      <AlertDescription className="space-y-3">
        {result.filename && <p>{result.filename}</p>}
        {result.archiveSchemaVersion === TAG_ARCHIVE_SCHEMA_VERSION && (
          <p>
            Restore this backup in an updated app that supports page tags and collection rules. Keep
            your previous backup until you verify this one.
          </p>
        )}
        {result.archiveSchemaVersion === CRAFTING_ARCHIVE_SCHEMA_VERSION && (
          <p>
            Use the updated Organized Glitter web app to restore your crafting days. If your backup
            includes collections, make sure Collections is available. Keep your previous backup
            until you verify this one.
          </p>
        )}
        {result.archiveSchemaVersion === COLLECTION_ARCHIVE_SCHEMA_VERSION && (
          <p>
            This is a version 6 backup with collections. Restore it in an updated app with
            Collections available. Keep an older backup until you verify this one.
          </p>
        )}
        {hasWarnings && (
          <p>{pluralize(result.warningCount, 'warning')} occurred. Review the details below.</p>
        )}
        <ArchiveWarnings warnings={result.warnings} />
      </AlertDescription>
    </Alert>
  );
}

function ArchiveImportResultAlert({ result }: { result: ArchiveImportResult }) {
  const [instance, setInstance] = useState({ result, version: 0 });

  if (instance.result !== result) {
    setInstance({ result, version: instance.version + 1 });
  }

  return <ArchiveImportResultContent key={instance.version} result={result} />;
}

function ArchiveImportResultContent({ result }: { result: ArchiveImportResult }) {
  const [showAllErrors, setShowAllErrors] = useState(false);
  const [visibleErrorCount, setVisibleErrorCount] = useState(100);
  const hiddenErrorCount = Math.max(result.errors.length - 4 - visibleErrorCount, 0);
  const collections = result.collections;
  const additions = [
    { label: 'Diamond projects created', value: result.createdProjectCount },
    { label: 'Coloring books created', value: result.createdColoringBookCount },
    { label: 'Progress notes created', value: result.createdProgressNoteCount },
    { label: 'Photos imported', value: result.importedPhotoCount },
  ].filter(item => item.value > 0);
  const details = [
    { label: 'Existing records matched', value: result.matchedExistingRecordCount },
    { label: 'Records skipped', value: result.skippedRecordCount },
    { label: 'Page photos skipped', value: result.skippedPagePhotoCount },
    { label: 'Page photos deferred', value: result.deferredPagePhotoCount },
    { label: 'Collections unchanged', value: collections?.skipped ?? 0 },
    { label: 'Incomplete collections', value: collections?.incomplete ?? 0 },
    { label: 'Unmatched items', value: collections?.unavailableMemberships ?? 0 },
    { label: 'Items that failed to save', value: collections?.failedMemberships ?? 0 },
    { label: 'Warnings', value: result.warnings.length },
    { label: 'Errors', value: result.errors.length },
  ].filter(item => item.value > 0);
  const summaries =
    collections?.summaries.filter(
      item =>
        item.created || item.added || item.skipped || item.unavailable.length || item.failed.length
    ) ?? [];
  const summaryRef = useRef<HTMLDivElement>(null);
  React.useEffect(() => {
    if (collections) summaryRef.current?.focus();
  }, [collections]);
  return (
    <Alert
      variant={result.success ? 'default' : 'destructive'}
      role="group"
      aria-label="Archive import result"
      ref={summaryRef}
      tabIndex={-1}
    >
      {result.success ? <Check className="size-4" /> : <AlertCircle className="size-4" />}
      <AlertTitle>
        {result.success
          ? 'Archive import summary'
          : result.errors.length
            ? 'Archive import completed with errors'
            : 'Archive import completed with issues'}
      </AlertTitle>
      <AlertDescription className="space-y-4">
        {additions.length > 0 && <CountGrid items={additions} />}
        {summaries.length > 0 && (
          <ul className="space-y-3 wrap-anywhere">
            {summaries.map(item => (
              <li key={item.key}>
                <p className="font-medium">{item.name}</p>
                {item.created && <p>Collection created</p>}
                {item.added > 0 && <p>{pluralize(item.added, 'item')} added</p>}
                {item.skipped > 0 && <p>You skipped {pluralize(item.skipped, 'item')}.</p>}
                {item.unavailable.length > 0 && (
                  <p>
                    Could not match {item.unavailable.join(', ')}. Check your library for missing or
                    duplicate items and retry this backup.
                  </p>
                )}
                {item.failed.length > 0 && (
                  <p>
                    Could not save {item.failed.join(', ')}. Retry this backup to finish adding
                    these items.
                  </p>
                )}
              </li>
            ))}
          </ul>
        )}
        {!summaries.length && !additions.length && result.success && <p>Nothing new to add.</p>}
        {details.length > 0 && (
          <details>
            <summary className="min-h-11 cursor-pointer py-3 font-medium">
              View restore details
            </summary>
            <CountGrid items={details} />
          </details>
        )}
        {!result.success && result.errors.length > 0 && (
          <div>
            <p className="font-medium">{result.errors.length > 4 ? 'First errors' : 'Errors'}</p>
            <ul className="mt-2 list-disc space-y-1 pl-5">
              {result.errors.slice(0, 4).map((error, index) => (
                <li key={`${index}-${error}`}>{error}</li>
              ))}
            </ul>
            {result.errors.length > 4 && (
              <details
                className="text-muted-foreground mt-2"
                onToggle={event => setShowAllErrors(event.currentTarget.open)}
              >
                <summary className="text-foreground inline-flex min-h-11 cursor-pointer items-center font-medium">
                  View {result.errors.length - 4} more errors
                </summary>
                {showAllErrors && (
                  <div>
                    <ul className="mt-2 list-disc space-y-1 pl-5">
                      {result.errors.slice(4, 4 + visibleErrorCount).map((error, index) => (
                        <li key={`${index + 4}-${error}`}>{error}</li>
                      ))}
                    </ul>
                    {result.errors.length > 104 && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="mt-3 min-h-11"
                        aria-disabled={hiddenErrorCount === 0}
                        onClick={() => {
                          if (hiddenErrorCount > 0) {
                            setVisibleErrorCount(count => count + 100);
                          }
                        }}
                      >
                        {hiddenErrorCount > 0
                          ? `Show next ${Math.min(100, hiddenErrorCount)} errors (${hiddenErrorCount} remaining)`
                          : 'All errors shown'}
                      </Button>
                    )}
                  </div>
                )}
              </details>
            )}
          </div>
        )}
        <ArchiveWarnings warnings={result.warnings.slice(0, 5)} />
      </AlertDescription>
    </Alert>
  );
}

function ValidationNoteList({ issues }: { issues: ProjectImportStats['validationIssues'] }) {
  return (
    <ul className="mt-2 list-disc space-y-1 pl-5">
      {issues.map(issue => (
        <li
          key={`${issue.row ?? ''}-${issue.field}-${issue.originalValue}-${issue.correctedValue ?? ''}-${issue.message}`}
        >
          {issue.row ? `Row ${issue.row}, ` : ''}
          {issue.field}: {issue.message}
        </li>
      ))}
    </ul>
  );
}

function SkippedRowList({ rows }: { rows: NonNullable<ProjectImportStats['skippedRows']> }) {
  return (
    <ul className="mt-2 list-disc space-y-1 pl-5">
      {rows.map(({ row, title }) => (
        <li key={row} className="[overflow-wrap:anywhere]">
          Row {row}, {title}
        </li>
      ))}
    </ul>
  );
}

export function CsvImportResultAlert({
  importStats,
  title = 'CSV import complete',
}: {
  importStats: ProjectImportStats;
  title?: string;
}) {
  const issueCount = importStats.validationIssues.length;
  const tagWarningCount = importStats.tagWarnings.length;
  const skippedRows = importStats.skippedRows ?? [];
  const hasErrors = importStats.failed > 0 || importStats.errors.length > 0;
  const hasWarnings = issueCount > 0 || tagWarningCount > 0 || skippedRows.length > 0;
  let resultTitle = title;
  if (hasErrors) {
    resultTitle = 'CSV import completed with issues';
  } else if (hasWarnings) {
    resultTitle = `${title} with notes`;
  }

  return (
    <Alert
      variant={hasErrors && importStats.successful === 0 ? 'destructive' : 'default'}
      role="group"
      aria-label="CSV import result"
    >
      {hasErrors || hasWarnings ? <AlertCircle className="size-4" /> : <Check className="size-4" />}
      <AlertTitle>{resultTitle}</AlertTitle>
      <AlertDescription className="space-y-4">
        <p>
          Imported {importStats.successful}, failed {importStats.failed}, validation issues{' '}
          {issueCount}, tag warnings {tagWarningCount}
          {importStats.skipped ? `, skipped ${importStats.skipped}` : ''}.
        </p>
        <CountGrid
          items={[
            { label: 'Imported', value: importStats.successful },
            { label: 'Failed', value: importStats.failed },
            ...(importStats.skipped ? [{ label: 'Skipped', value: importStats.skipped }] : []),
            { label: 'Validation issues', value: issueCount },
            { label: 'Tag warnings', value: tagWarningCount },
          ]}
        />
        {(importStats.errors.length > 0 ||
          skippedRows.length > 0 ||
          importStats.tagWarnings.length > 0 ||
          importStats.validationIssues.length > 0) && (
          <div className="space-y-3">
            {importStats.errors.length > 0 && (
              <div>
                <p className="font-medium">First errors</p>
                <ul className="mt-2 list-disc space-y-1 pl-5">
                  {importStats.errors.slice(0, 4).map(error => (
                    <li key={error}>{error}</li>
                  ))}
                </ul>
              </div>
            )}
            {skippedRows.length > 0 && (
              <div>
                <p className="font-medium">Skipped, already in your library</p>
                <SkippedRowList rows={skippedRows.slice(0, 4)} />
                {skippedRows.length > 4 && (
                  <details className="mt-2">
                    <summary className="cursor-pointer font-medium">
                      Show all {skippedRows.length} skipped rows
                    </summary>
                    <SkippedRowList rows={skippedRows} />
                  </details>
                )}
              </div>
            )}
            {importStats.validationIssues.length > 0 && (
              <div>
                <p className="font-medium">Validation notes</p>
                <ValidationNoteList issues={importStats.validationIssues.slice(0, 4)} />
                {issueCount > 4 && (
                  <details className="mt-2">
                    <summary className="cursor-pointer font-medium">
                      Show all {issueCount} validation notes
                    </summary>
                    <ValidationNoteList issues={importStats.validationIssues} />
                  </details>
                )}
              </div>
            )}
            {importStats.tagWarnings.length > 0 && (
              <div>
                <p className="font-medium">Tag warnings</p>
                <ul className="mt-2 list-disc space-y-1 pl-5">
                  {importStats.tagWarnings.slice(0, 4).map(warning => (
                    <li key={warning}>{warning}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </AlertDescription>
    </Alert>
  );
}

function ProjectImportProgress({
  projectImportProgress,
  importStats,
}: {
  projectImportProgress: number;
  importStats: ProjectImportStats;
}) {
  return (
    <div className="space-y-2">
      <Progress
        value={projectImportProgress}
        className="h-2"
        aria-label="Import progress"
        aria-valuetext={`${projectImportProgress}%`}
      />
      <output
        className="text-muted-foreground block space-y-1"
        aria-live="polite"
        aria-atomic="true"
      >
        <span className="block text-sm">Working, {projectImportProgress}%</span>
        {importStats.currentProject && (
          <span className="block text-xs italic">
            Currently importing: {importStats.currentProject}
          </span>
        )}
      </output>
    </div>
  );
}

function DacPreviewPanel({ preview }: { preview: DacCsvPreview }) {
  const hasProjects = preview.projectCount > 0;
  const hasWarnings = preview.warnings.length > 0;

  return (
    <Alert variant={!hasProjects && hasWarnings ? 'destructive' : 'default'}>
      {!hasProjects && hasWarnings ? (
        <AlertCircle className="size-4" />
      ) : (
        <FileText className="size-4" />
      )}
      <AlertTitle>{hasProjects ? 'DAC preview ready' : 'DAC preview needs attention'}</AlertTitle>
      <AlertDescription className="space-y-3">
        <p>
          {pluralize(preview.projectCount, 'project')} parsed,{' '}
          {pluralize(preview.skippedRowCount, 'row')} skipped,{' '}
          {pluralize(preview.duplicateProjectCount, 'duplicate')} found,{' '}
          {pluralize(preview.warnings.length, 'warning')}.
        </p>
        <CountGrid
          items={[
            { label: 'Projects parsed', value: preview.projectCount },
            { label: 'Rows skipped', value: preview.skippedRowCount },
            { label: 'Duplicates found', value: preview.duplicateProjectCount },
            { label: 'Warnings', value: preview.warnings.length },
          ]}
        />
        {preview.firstTitles.length > 0 && (
          <p>
            First titles: <span className="font-medium">{preview.firstTitles.join(', ')}</span>
          </p>
        )}
        <p className="text-muted-foreground">{preview.note}</p>
        {preview.warnings.length > 0 && (
          <ul className="list-disc space-y-1 pl-5">
            {preview.warnings.slice(0, 4).map(warning => (
              <li key={`${warning.row}-${warning.message}`}>
                Row {warning.row}: {warning.message}
              </li>
            ))}
          </ul>
        )}
      </AlertDescription>
    </Alert>
  );
}

function ExportTask({
  csvLoadingTarget,
  archiveExportLoading,
  archiveExportProgress,
  archiveExportResult,
  disabled,
  onExportDiamondProjectsCsv,
  onExportColoringBooksCsv,
  onExportColoringPagesCsv,
  onExportArchive,
}: {
  csvLoadingTarget: LibraryCsvExportTarget | null;
  archiveExportLoading: boolean;
  archiveExportProgress: number;
  archiveExportResult: ArchiveExportResult | null;
  disabled?: boolean;
  onExportDiamondProjectsCsv: () => void;
  onExportColoringBooksCsv: () => void;
  onExportColoringPagesCsv: () => void;
  onExportArchive: () => void;
}) {
  const csvExportLoading = csvLoadingTarget !== null;

  return (
    <div className="space-y-6">
      <div className="space-y-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
          <Button
            type="button"
            size="lg"
            className={touchActionClass}
            onClick={onExportArchive}
            disabled={disabled || archiveExportLoading}
          >
            <FileArchive className="mr-2 size-4" />
            Download full backup
          </Button>
          <div className="flex flex-wrap items-center gap-2">
            <FormatChip>.zip</FormatChip>
            <FormatChip>.csv</FormatChip>
            <span className="text-muted-foreground text-xs">
              CSV data plus supported photos for diamond projects, progress notes, coloring books,
              and coloring pages.
            </span>
          </div>
        </div>
        <p className="text-muted-foreground text-sm">
          Full backups include collections and their items. To restore them, use an updated app with
          Collections available. Keep your previous backup until you verify the new one.
        </p>

        <div className="border-border/50 space-y-3 border-t pt-4">
          <p className="text-muted-foreground text-xs font-semibold">
            Or export spreadsheet data only
          </p>
          <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap">
            <Button
              type="button"
              variant="glass"
              className={touchActionClass}
              onClick={onExportDiamondProjectsCsv}
              disabled={disabled || csvExportLoading}
            >
              <Download className="mr-2 size-4" />
              Diamond projects CSV
            </Button>
            <Button
              type="button"
              variant="glass"
              className={touchActionClass}
              onClick={onExportColoringBooksCsv}
              disabled={disabled || csvExportLoading}
            >
              <Download className="mr-2 size-4" />
              Coloring books CSV
            </Button>
            <Button
              type="button"
              variant="glass"
              className={touchActionClass}
              onClick={onExportColoringPagesCsv}
              disabled={disabled || csvExportLoading}
            >
              <Download className="mr-2 size-4" />
              Coloring pages CSV
            </Button>
          </div>
        </div>
      </div>

      {archiveExportLoading && (
        <div className="space-y-2">
          <Progress
            value={archiveExportProgress}
            className="h-2"
            aria-label="Export progress"
            aria-valuetext={`${archiveExportProgress}%`}
          />
          <output
            className="text-muted-foreground block text-sm"
            aria-live="polite"
            aria-atomic="true"
          >
            Exporting archive, {archiveExportProgress}%
          </output>
        </div>
      )}

      {archiveExportResult && <ArchiveResultAlert result={archiveExportResult} />}
    </div>
  );
}

function ProjectDataTask({
  organizedCsvInputRef,
  organizedCsvFile,
  importBusy,
  disabled,
  projectImportLoading,
  projectImportProgress,
  importStats,
  showProjectImportResult,
  onOrganizedCsvChange,
  onSelectOrganizedCsv,
  onOrganizedCsvImport,
}: {
  organizedCsvInputRef: React.RefObject<HTMLInputElement | null>;
  organizedCsvFile: File | null;
  importBusy: boolean;
  disabled?: boolean;
  projectImportLoading: boolean;
  projectImportProgress: number;
  importStats: ProjectImportStats;
  showProjectImportResult: boolean;
  onOrganizedCsvChange: (event: React.ChangeEvent<HTMLInputElement>) => void;
  onSelectOrganizedCsv: () => void;
  onOrganizedCsvImport: () => void;
}) {
  return (
    <>
      <input
        ref={organizedCsvInputRef}
        aria-label="Organized Glitter CSV file"
        type="file"
        accept=".csv,text/csv"
        className="sr-only"
        onChange={onOrganizedCsvChange}
      />

      <details className="group border-border/50 open:bg-muted/30 -mx-2 rounded-md px-2 py-1.5 [&_summary::-webkit-details-marker]:hidden">
        <summary className="text-muted-foreground hover:text-foreground flex cursor-pointer items-center gap-1.5 text-xs font-medium select-none">
          <span className="transition-transform group-open:rotate-90" aria-hidden>
            ▸
          </span>
          Template workflow
        </summary>
        <ol className="text-muted-foreground mt-2 list-decimal space-y-1 pl-7 text-sm">
          <li>Download the CSV template.</li>
          <li>Fill in one diamond project per row.</li>
          <li>Select the completed CSV and import it here.</li>
          <li>Use Import photos later if you want to attach cover or progress images.</li>
        </ol>
      </details>

      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap">
        <Button
          type="button"
          variant="glass"
          className={touchActionClass}
          onClick={downloadCSVTemplate}
          disabled={disabled}
        >
          <FileText className="mr-2 size-4" />
          Download template
        </Button>
        <Button
          type="button"
          variant="glass"
          className={touchActionClass}
          onClick={onSelectOrganizedCsv}
          disabled={importBusy}
        >
          <UploadCloud className="mr-2 size-4" />
          Select completed CSV
        </Button>
        <Button
          type="button"
          className={touchActionClass}
          onClick={onOrganizedCsvImport}
          disabled={!organizedCsvFile || importBusy}
        >
          <FileInput className="mr-2 size-4" />
          Import CSV
        </Button>
      </div>
      {organizedCsvFile && <SelectedFileSummary file={organizedCsvFile} />}

      {projectImportLoading && (
        <ProjectImportProgress
          projectImportProgress={projectImportProgress}
          importStats={importStats}
        />
      )}

      {showProjectImportResult && (
        <CsvImportResultAlert importStats={importStats} title="CSV import complete" />
      )}
    </>
  );
}

function DacImportTask({
  dacCsvInputRef,
  dacCsvFile,
  dacPreview,
  importBusy,
  projectImportLoading,
  projectImportProgress,
  importStats,
  showDacImportResult,
  onDacCsvChange,
  onSelectDacCsv,
  onDacImport,
}: {
  dacCsvInputRef: React.RefObject<HTMLInputElement | null>;
  dacCsvFile: File | null;
  dacPreview: DacCsvPreview | null;
  importBusy: boolean;
  projectImportLoading: boolean;
  projectImportProgress: number;
  importStats: ProjectImportStats;
  showDacImportResult: boolean;
  onDacCsvChange: (event: React.ChangeEvent<HTMLInputElement>) => void;
  onSelectDacCsv: () => void;
  onDacImport: () => void;
}) {
  return (
    <>
      <input
        ref={dacCsvInputRef}
        aria-label="Diamond Art Club CSV file"
        type="file"
        accept=".csv,text/csv"
        className="sr-only"
        onChange={onDacCsvChange}
      />

      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap">
        <Button
          type="button"
          variant="glass"
          className={touchActionClass}
          onClick={onSelectDacCsv}
          disabled={importBusy}
        >
          <UploadCloud className="mr-2 size-4" />
          Select DAC CSV
        </Button>
        <Button
          type="button"
          className={touchActionClass}
          onClick={onDacImport}
          disabled={!dacPreview || dacPreview.projectCount === 0 || importBusy}
        >
          <FileInput className="mr-2 size-4" />
          Import DAC projects
        </Button>
      </div>

      {dacCsvFile && <SelectedFileSummary file={dacCsvFile} label="Selected DAC CSV" />}
      {dacPreview && <DacPreviewPanel preview={dacPreview} />}

      {projectImportLoading && (
        <ProjectImportProgress
          projectImportProgress={projectImportProgress}
          importStats={importStats}
        />
      )}

      {showDacImportResult && (
        <CsvImportResultAlert importStats={importStats} title="DAC import complete" />
      )}
    </>
  );
}

export function DataImportExportSections({
  accountId,
  disabled: loading = false,
}: DataImportExportSectionsProps) {
  const [gemsBusy, setGemsBusy] = useState(false);
  const [coloringBusy, setColoringBusy] = useState(false);
  const disabled = loading || gemsBusy || coloringBusy;
  const { isLoading } = useMetadata();
  const metadataLoading = isLoading.companies || isLoading.artists || isLoading.tags;
  const {
    importProjectsFromCSV,
    importDacProjectsFromCSV,
    loading: projectImportLoading,
    progress: projectImportProgress,
    importStats,
  } = useProjectImport();
  const {
    exportDiamondProjectsCsv,
    exportColoringBooksCsv,
    exportColoringPagesCsv,
    loadingTarget: csvLoadingTarget,
  } = useLibraryCsvExport();
  const {
    exportArchive,
    loading: archiveExportLoading,
    progress: archiveExportProgress,
    lastResult: archiveExportResult,
  } = useDataArchiveExport();
  const {
    importArchive,
    loading: archiveImportLoading,
    lastResult: archiveImportResult,
    v3Result: archiveV3Result,
    progress: archiveImportProgress,
    error: archiveImportError,
    collectionReview,
    cancelImport: cancelArchiveImport,
    clearResult: clearArchiveImportResult,
  } = useDataArchiveImport();
  const bulkPhotoImport = useBulkPhotoImport();

  const [pageState, setPageState] = useState<DataImportExportState>({
    organizedCsvFile: null,
    dacCsvFile: null,
    dacPreview: null,
    archiveFiles: [],
    selectedArchiveFiles: [],
    projectImportResultMode: null,
  });
  const {
    organizedCsvFile,
    dacCsvFile,
    dacPreview,
    archiveFiles,
    selectedArchiveFiles,
    projectImportResultMode,
  } = pageState;

  const patchPageState = (patch: Partial<DataImportExportState>) => {
    setPageState(prev => ({ ...prev, ...patch }));
  };

  const inputRefs = {
    organizedCsv: useRef<HTMLInputElement | null>(null),
    dacCsv: useRef<HTMLInputElement | null>(null),
  } satisfies Record<FileInputKind, React.RefObject<HTMLInputElement | null>>;

  const selectFile = (kind: FileInputKind) => inputRefs[kind].current?.click();

  const handleOrganizedCsvChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    patchPageState({
      organizedCsvFile: event.target.files?.[0] ?? null,
      projectImportResultMode: null,
    });
  };

  const dacSelection = useRef(0);
  const handleDacCsvChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const selection = ++dacSelection.current;
    const file = event.target.files?.[0] ?? null;
    patchPageState({
      dacCsvFile: file,
      dacPreview: null,
      projectImportResultMode: null,
    });
    if (!file) return;
    try {
      const preview = await parseDacCsvFile(file);
      if (selection !== dacSelection.current) return;
      patchPageState({ dacPreview: preview });
      captureImportExportEvent(AnalyticsEvent.DAC_IMPORT_PREVIEWED, {
        source: 'dac_csv',
        status: getImportExportStatus({
          success: preview.projectCount > 0,
          records: preview.projectCount,
          warnings: preview.warnings.length,
        }),
        records: preview.projectCount,
        skipped: preview.skippedRowCount,
        warnings: preview.warnings.length,
        file_size_bucket: bucketFileSize(file.size),
      });
    } catch (error) {
      if (selection !== dacSelection.current) return;
      captureImportExportException(error, {
        source: 'dac_import',
        operation: 'preview_dac_csv',
        status: 'failed',
        failed_count: 1,
      });
      captureImportExportEvent(AnalyticsEvent.DAC_IMPORT_PREVIEWED, {
        source: 'dac_csv',
        status: 'failed',
        records: 0,
        errors: 1,
        file_size_bucket: bucketFileSize(file.size),
      });
      patchPageState({
        dacPreview: {
          source: 'diamond-art-club',
          projectCount: 0,
          skippedRowCount: 0,
          duplicateProjectCount: 0,
          firstTitles: [],
          warnings: [
            {
              row: 1,
              message: error instanceof Error ? error.message : 'Could not parse DAC CSV',
            },
          ],
          projects: [],
          note: 'Diamond Art Club CSV does not include photo files.',
        },
      });
    }
  };

  const handleOrganizedCsvImport = async () => {
    if (!organizedCsvFile) return;
    patchPageState({ projectImportResultMode: 'organized-csv' });
    const success = await importProjectsFromCSV(organizedCsvFile);
    if (success) {
      patchPageState({ organizedCsvFile: null });
      if (inputRefs.organizedCsv.current) inputRefs.organizedCsv.current.value = '';
    }
  };

  const handleDacImport = async () => {
    if (!dacCsvFile || !dacPreview || dacPreview.projectCount === 0) return;
    patchPageState({ projectImportResultMode: 'dac' });
    const success = await importDacProjectsFromCSV(dacCsvFile);
    if (success) {
      patchPageState({ dacCsvFile: null, dacPreview: null });
      if (inputRefs.dacCsv.current) inputRefs.dacCsv.current.value = '';
    }
  };

  const importBusy = disabled || projectImportLoading || metadataLoading;
  const hasProjectImportResult =
    !projectImportLoading &&
    (importStats.total > 0 ||
      importStats.successful > 0 ||
      importStats.failed > 0 ||
      importStats.errors.length > 0 ||
      importStats.tagWarnings.length > 0 ||
      importStats.validationIssues.length > 0);
  const showOrganizedCsvImportResult =
    projectImportResultMode === 'organized-csv' && hasProjectImportResult;
  const showDacImportResult = projectImportResultMode === 'dac' && hasProjectImportResult;

  const organizedCsvStep: ImportStep = showOrganizedCsvImportResult
    ? 3
    : projectImportLoading && projectImportResultMode === 'organized-csv'
      ? 3
      : organizedCsvFile
        ? 2
        : 1;

  const dacCsvStep: ImportStep = showDacImportResult
    ? 3
    : projectImportLoading && projectImportResultMode === 'dac'
      ? 3
      : dacPreview
        ? 2
        : 1;

  const photoStep: ImportStep = bulkPhotoImport.lastResult
    ? 3
    : bulkPhotoImport.loading
      ? 3
      : bulkPhotoImport.rows.length > 0
        ? 2
        : 1;

  return (
    <div className="space-y-6">
      <DataRegionPanel
        direction="in"
        title="Import"
        description="Bring projects and photos into Organized Glitter."
        aria-busy={disabled}
      >
        {GemsFlowImport && accountId && betaFeature('og-gemsflow-import') && (
          <React.Suspense fallback={null}>
            <GemsFlowImport
              key={accountId}
              accountId={accountId}
              disabled={
                loading ||
                coloringBusy ||
                projectImportLoading ||
                metadataLoading ||
                archiveImportLoading ||
                bulkPhotoImport.loading
              }
              onBusy={setGemsBusy}
            />
          </React.Suspense>
        )}
        <ImportSourceCard
          icon={FileSpreadsheet}
          title="Organized Glitter CSV"
          description="Download the CSV template, fill in your diamond project rows, then import the completed file. While you can't import photos as part of the spreadsheet, you can attach them after you import your projects with the photo import option below."
          formats={<FormatChip>.csv</FormatChip>}
          step={organizedCsvStep}
        >
          <ProjectDataTask
            organizedCsvInputRef={inputRefs.organizedCsv}
            organizedCsvFile={organizedCsvFile}
            importBusy={importBusy}
            disabled={disabled}
            projectImportLoading={
              projectImportLoading && projectImportResultMode === 'organized-csv'
            }
            projectImportProgress={projectImportProgress}
            importStats={importStats}
            showProjectImportResult={showOrganizedCsvImportResult}
            onOrganizedCsvChange={handleOrganizedCsvChange}
            onSelectOrganizedCsv={() => selectFile('organizedCsv')}
            onOrganizedCsvImport={handleOrganizedCsvImport}
          />
        </ImportSourceCard>

        {accountId && (
          <ColoringCsvImport
            key={accountId}
            accountId={accountId}
            disabled={
              disabled ||
              projectImportLoading ||
              archiveImportLoading ||
              bulkPhotoImport.loading ||
              archiveExportLoading ||
              !!csvLoadingTarget
            }
            onBusy={setColoringBusy}
          />
        )}
        <ImportSourceCard
          icon={FileSpreadsheet}
          title="Diamond Art Club CSV"
          description={
            <>
              Import Diamond Art Club order exports as purchased diamond projects. To get the CSV,
              log into your Diamond Art Club account and go to{' '}
              <a
                href="https://www.diamondartclub.com/pages/orders?view=orders-page"
                target="_blank"
                rel="noreferrer"
                className="text-primary underline-offset-4 hover:underline"
              >
                your Orders page
              </a>
              . DAC order CSVs do not include photos, but cover and progress images can be attached
              afterwards by uploading them below.
            </>
          }
          formats={<FormatChip>.csv</FormatChip>}
          step={dacCsvStep}
        >
          <DacImportTask
            dacCsvInputRef={inputRefs.dacCsv}
            dacCsvFile={dacCsvFile}
            dacPreview={dacPreview}
            importBusy={importBusy}
            projectImportLoading={projectImportLoading && projectImportResultMode === 'dac'}
            projectImportProgress={projectImportProgress}
            importStats={importStats}
            showDacImportResult={showDacImportResult}
            onDacCsvChange={handleDacCsvChange}
            onSelectDacCsv={() => selectFile('dacCsv')}
            onDacImport={handleDacImport}
          />
        </ImportSourceCard>

        <ImportSourceCard
          icon={Images}
          title="Photos"
          description="Upload a ZIP file or folder of images, review matches to your existing projects, and then import photos. You can import them as both project and progress note photos."
          formats={
            <>
              <FormatChip>.zip</FormatChip>
              <FormatChip>folder</FormatChip>
            </>
          }
          step={photoStep}
        >
          <PhotoImportTask
            bulkPhotoImport={bulkPhotoImport}
            showProgress={bulkPhotoImport.loading && !projectImportLoading && !archiveImportLoading}
            disabled={disabled}
          />
        </ImportSourceCard>
      </DataRegionPanel>

      <DataRegionPanel
        direction="restore"
        title="Restore archive"
        description="Restore from an archive ZIP. Creates new records in this account, skips duplicates where it can match them."
        aria-busy={disabled}
      >
        <MultipartRestorePanel
          files={archiveFiles}
          selectedFiles={selectedArchiveFiles}
          busy={archiveImportLoading}
          disabled={disabled}
          progress={archiveImportProgress}
          error={archiveImportError}
          result={archiveV3Result}
          onFilesChange={files => {
            patchPageState({
              archiveFiles: files,
              selectedArchiveFiles: files,
            });
            clearArchiveImportResult();
          }}
          onSelectedFilesChange={files => {
            patchPageState({ selectedArchiveFiles: files });
            clearArchiveImportResult();
          }}
          onRestore={() => {
            void importArchive(selectedArchiveFiles);
          }}
          onCancel={cancelArchiveImport}
        />
        {collectionReview && (
          <ArchiveCollectionReview
            key={collectionReview.review.archived.restore_key}
            review={collectionReview.review}
            decide={collectionReview.decide}
          />
        )}
        {archiveImportResult && <ArchiveImportResultAlert result={archiveImportResult} />}
      </DataRegionPanel>

      <DataRegionPanel
        direction="out"
        title="Export"
        description="Take your data with you."
        aria-busy={disabled}
      >
        <ExportTask
          csvLoadingTarget={csvLoadingTarget}
          archiveExportLoading={archiveExportLoading}
          archiveExportProgress={archiveExportProgress}
          archiveExportResult={archiveExportResult}
          disabled={disabled}
          onExportDiamondProjectsCsv={exportDiamondProjectsCsv}
          onExportColoringBooksCsv={exportColoringBooksCsv}
          onExportColoringPagesCsv={exportColoringPagesCsv}
          onExportArchive={exportArchive}
        />
      </DataRegionPanel>
    </div>
  );
}
