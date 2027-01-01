import { useUserTimezone } from '@/hooks/useUserTimezone';
import { useState, useRef, useLayoutEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Link, useLocation } from 'react-router-dom';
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
import { ColoringCsvReview } from './ColoringCsvReview';
import type { ColoringRow } from '../csv/coloringCsv';

type ImportResult = {
  kind: 'book' | 'page';
  items: Awaited<ReturnType<typeof saveColoring>>;
  message: string;
  scrollTop: number;
};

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
    filename: string;
    rows: ColoringRow[];
    text: string;
    identity: ReturnType<typeof captureSessionIdentity>;
  }>();
  const location = useLocation();
  const resultKey = ['coloringCsvResult', accountId, captureSessionIdentity().epoch, location.key];
  const [result, setResult] = useState(() => client.getQueryData<ImportResult>(resultKey));
  const [expanded, setExpanded] = useState(!!result);
  const [message, setMessage] = useState(result?.message ?? '');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const list = useRef<HTMLUListElement>(null);
  useLayoutEffect(() => {
    if (expanded && result && list.current) list.current.scrollTop = result.scrollTop;
  }, [expanded, result]);
  const rows = plan?.rows ?? [];
  const count = rows.filter(r => !r.skip).length;
  async function select(input: File) {
    setPlan(undefined);
    client.removeQueries({ queryKey: resultKey, exact: true });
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
      const list = useRef<HTMLUListElement>(null);
      useLayoutEffect(() => {
        if (expanded && result && list.current) list.current.scrollTop = result.scrollTop;
      }, [expanded, result]);
      const rows = await reviewColoring(text, accountId, timezone);
      assertImportSession(identity);
      setPlan({ identity, text, rows, filename: input.name });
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
      const summary =
        done +
        ' ' +
        countUnit(done, kind) +
        ' imported' +
        (skipped ? ', ' + skipped + ' skipped' : '');
      setMessage(summary);
      setResult({ kind, items, message: summary, scrollTop: 0 });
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
      title="Coloring books and pages CSV"
      description={
        !error &&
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
      formats={null}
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
      <p role="status" className="empty:sr-only">
        {message}
      </p>
      {error && (
        <p role="alert" className="text-destructive wrap-anywhere">
          {error}
        </p>
      )}
      {!plan && (
        <div className={result ? 'grid gap-3' : 'flex flex-wrap gap-2'}>
          {result ? (
            <>
              <Button type="button" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
                {expanded ? 'Hide' : 'View'} imported {result.kind === 'book' ? 'books' : 'pages'}
              </Button>
              {expanded && (
                <ul className="max-h-60 divide-y overflow-auto" ref={list}>
                  {result.items.map(item => (
                    <li key={item.href}>
                      <Link
                        className="text-link flex min-h-11 items-center justify-between gap-2 wrap-anywhere hover:underline"
                        to={item.href}
                        onClick={() =>
                          client.setQueryData(resultKey, {
                            ...result,
                            scrollTop: list.current?.scrollTop ?? 0,
                          })
                        }
                      >
                        {item.title}
                        <ArrowRight className="size-4 shrink-0" aria-hidden />
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </>
          ) : (
            !error && (
              <>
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
              </>
            )
          )}
          <Button
            type="button"
            variant={result ? 'glass' : 'default'}
            disabled={disabled || saving}
            onClick={() => file.current?.click()}
          >
            {result
              ? 'Import another CSV'
              : error && !message
                ? 'Choose corrected CSV'
                : 'Choose coloring CSV'}
          </Button>
          {error && !message && (
            <Button
              type="button"
              variant="link"
              onClick={() => downloadCsv(coloringBooksToCsv([]), 'coloring-books.csv')}
            >
              Download Books template
            </Button>
          )}
          {error && !message && (
            <Button
              type="button"
              variant="link"
              onClick={() => downloadCsv(coloringPagesToCsv([]), 'coloring-pages.csv')}
            >
              Download Pages template
            </Button>
          )}
        </div>
      )}
      {plan && !saving && (
        <ColoringCsvReview
          rows={rows}
          filename={plan.filename}
          disabled={disabled}
          onSave={() => void save()}
          onChoose={() => file.current?.click()}
        />
      )}
    </ImportSourceCard>
  );
}
