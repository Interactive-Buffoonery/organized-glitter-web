import { useUserTimezone } from '@/hooks/useUserTimezone';
import { useState, useRef } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { countUnit } from '@/utils/countUnit';
import { ArrowRight, FileSpreadsheet } from 'lucide-react';
import { ImportSourceCard } from '@/components/profile/data-tab/ImportSourceCard';
import { Button } from '@/components/ui/button';
import { captureSessionIdentity } from '@/services/auth/sessionIdentity';
import { readCsvText } from '@/utils/csv/csvImport';
import { downloadCsv, coloringBooksToCsv, coloringPagesToCsv } from '@/utils/csv/csvExport';
import { PROJECT_IMAGE_MAX_FILE_SIZE } from '@/components/projects/ProgressNoteForm/constants';
import { invalidateImportExportQueries } from '../archive/importInvalidation';
import { assertImportSession } from '../csv/importSession';
import { reviewColoring, saveColoring } from '../csv/saveColoring';
import type { ColoringRow } from '../csv/coloringCsv';

export function ColoringCsvImport({
  accountId,
  disabled,
  onBusy,
}: {
  accountId: string;
  disabled: boolean;
  onBusy: (busy: boolean) => void;
}) {
  const timezone = useUserTimezone();
  const client = useQueryClient();
  const file = useRef<HTMLInputElement>(null);
  const [plan, setPlan] = useState<{
    rows: ColoringRow[];
    text: string;
    identity: ReturnType<typeof captureSessionIdentity>;
  }>();
  const [result, setResult] = useState<{
    kind: 'book' | 'page';
    items: Awaited<ReturnType<typeof saveColoring>>;
  }>();
  const [expanded, setExpanded] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const rows = plan?.rows ?? [];
  const count = rows.filter(r => !r.skip).length;
  async function select(input: File) {
    setPlan(undefined);
    setResult(undefined);
    setExpanded(false);
    setMessage('');
    setError('');
    onBusy(true);
    try {
      const identity = captureSessionIdentity();
      if (identity.accountId !== accountId) throw new Error('Sign in again.');
      if (input.size > PROJECT_IMAGE_MAX_FILE_SIZE)
        throw new Error('Split this CSV into smaller files.');
      const text = await readCsvText(input);
      assertImportSession(identity);
      const rows = await reviewColoring(text, accountId, timezone);
      assertImportSession(identity);
      setPlan({ identity, text, rows });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not read this spreadsheet.');
    } finally {
      onBusy(false);
    }
  }
  async function save() {
    if (!plan || saving) return;
    setSaving(true);
    onBusy(true);
    setError('');
    let done = 0;
    try {
      const items = await saveColoring(plan.text, rows, plan.identity, timezone, n => {
        done = n;
        setMessage(n + ' of ' + count + ' imported');
      });
      assertImportSession(plan.identity);
      const kind = rows[0]?.book ? 'book' : 'page';
      const skipped = rows.length - done;
      setMessage(
        done +
          ' ' +
          countUnit(done, kind) +
          ' imported' +
          (skipped ? ', ' + skipped + ' skipped' : '')
      );
      setResult({ kind, items });
    } catch (e) {
      setMessage(done + ' rows finished. Check your Library before retrying.');
      setError(e instanceof Error ? e.message : 'Import stopped.');
    } finally {
      setPlan(undefined);
      await invalidateImportExportQueries(client);
      onBusy(false);
      setSaving(false);
    }
  }
  return (
    <ImportSourceCard
      icon={FileSpreadsheet}
      title="Coloring books and pages"
      description={
        !plan &&
        !result && (
          <>
            <span className="block">
              <strong>Adding books?</strong> Use the Books template. Organized Glitter will number
              the pages for you based on the Total Pages column.
            </span>
            <span className="mt-2 block">
              <strong>Updating pages?</strong> Use the Pages template. Match each page to a book in
              your Library by title and page number.
            </span>
            <span className="mt-2 block">Separate multiple tags with semicolons.</span>
          </>
        )
      }
      formats={<span>.csv</span>}
      step={saving || message ? 3 : plan ? 2 : 1}
    >
      <input
        hidden
        ref={file}
        type="file"
        accept=".csv"
        aria-label="Coloring CSV"
        onChange={e => {
          const input = e.target.files?.[0];
          e.target.value = '';
          if (input) void select(input);
        }}
      />
      {result ? (
        <div className="grid gap-3">
          <p role="status">{message}</p>
          <Button type="button" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
            {expanded ? 'Hide' : 'View'} imported {result.kind === 'book' ? 'books' : 'pages'}
          </Button>
          {expanded && (
            <ul className="max-h-60 divide-y overflow-auto">
              {result.items.map(item => (
                <li key={item.href}>
                  <Link
                    className="text-link flex min-h-11 items-center justify-between gap-2 wrap-anywhere hover:underline"
                    to={item.href}
                  >
                    {item.title}
                    <ArrowRight className="size-4 shrink-0" aria-hidden />
                  </Link>
                </li>
              ))}
            </ul>
          )}
          <Button
            type="button"
            disabled={disabled || saving}
            variant="glass"
            onClick={() => file.current?.click()}
          >
            Import another CSV
          </Button>
        </div>
      ) : (
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="glass"
            onClick={() => downloadCsv(coloringBooksToCsv([]), 'coloring-books.csv')}
          >
            Books template
          </Button>
          <Button
            type="button"
            variant="glass"
            onClick={() => downloadCsv(coloringPagesToCsv([]), 'coloring-pages.csv')}
          >
            Pages template
          </Button>
          <Button type="button" disabled={disabled || saving} onClick={() => file.current?.click()}>
            Choose coloring CSV
          </Button>
        </div>
      )}
      {plan && (
        <div className="space-y-3">
          <p>
            {count} to {rows[0]?.book ? 'add' : 'update'}, {rows.length - count} to skip
          </p>
          {rows[0]?.page && (
            <p>
              Filled values replace page details. Tags and mediums are added. Blank cells keep
              existing values.
            </p>
          )}
          <ul className="max-h-60 overflow-auto text-sm">
            {rows.map((row, i) => (
              <li className="border-border border-b py-2 break-words" key={i}>
                {row.title}
                {row.number ? ' · Page ' + row.number : ''} ·{' '}
                {row.skip ? 'Skip · ' + row.skip : row.book ? 'Add book' : 'Update page'}
                {!row.skip && row.tags.length ? ' · ' + row.tags.join(', ') : ''}
              </li>
            ))}
          </ul>
          <Button type="button" disabled={disabled || saving || !count} onClick={() => void save()}>
            Import {count} {count === 1 ? 'row' : 'rows'}
          </Button>
        </div>
      )}
      {!result && message && <p role="status">{message}</p>}
      {error && <p role="alert">{error}</p>}
    </ImportSourceCard>
  );
}
