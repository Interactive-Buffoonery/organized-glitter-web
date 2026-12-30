import { ChevronDown, ExternalLink, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import SegmentedControl from '@/components/shared/SegmentedControl';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Checkbox } from '@/components/ui/checkbox';
import {
  matchGemsFlowKits,
  planGemsFlowImport,
  type GemsFlowChoice,
  type GemsFlowImportPlan,
  type GemsFlowLibraryKit,
  type GemsFlowKitMatch,
  type GemsFlowFill,
} from './match';
import type { GemsFlowExport, GemsFlowWarningCode } from './reader';

type Props = {
  data: GemsFlowExport;
  library: readonly GemsFlowLibraryKit[];
  accountId: string;
  onImport: (plan: GemsFlowImportPlan) => void;
  onBack: () => void;
  busy?: boolean;
};

const labels: Record<keyof GemsFlowFill, string> = {
  outcome: 'Kept or gifted',
  tags: 'Tags',
  drillShape: 'Drill shape',
  drillCoverage: 'Drill coverage',
  width: 'Width (cm)',
  height: 'Height (cm)',
  colorCount: 'Colors',
  totalDiamonds: 'Total diamonds',
  artist: 'Artist',
  company: 'Company',
  sourceUrl: 'Link',
  price: 'Price',
  shippingCost: 'Shipping',
  tax: 'Tax',
  totalCost: 'Total paid',
  currency: 'Currency',
  rating: 'Rating',
  datePurchased: 'Purchased',
  dateReceived: 'Received',
  dateStarted: 'Started',
  dateCompleted: 'Completed',
  dateAbandoned: 'Abandoned',
  notes: 'Notes',
};

function additions(plan: GemsFlowImportPlan, id: string, patch: GemsFlowFill) {
  const fields = Object.entries(patch).map(([key, value]) => [
    labels[key as keyof GemsFlowFill],
    Array.isArray(value) ? value.join(', ') : String(value),
  ]);
  const extra = plan.related.get(id);
  if (extra?.photos.length) fields.push(['Photos', String(extra.photos.length)]);
  if (extra?.timeEntries.length)
    fields.push(['Time', extra.timeEntries.reduce((sum, t) => sum + t.minutes, 0) + ' min']);
  if (extra?.kitColors.length) fields.push(['Color chart', String(extra.kitColors.length)]);
  return fields;
}

const warningLabels: Record<GemsFlowWarningCode, string> = {
  unreadable_file: 'Couldn’t read this file',
  missing_column: 'Column not found',
  invalid_row: 'Couldn’t read this row',
  duplicate_row: 'Duplicate row',
  unknown_project: 'No matching kit',
  unknown_status: 'Unrecognized status',
  unknown_unit: 'Unrecognized unit',
  invalid_date: 'Couldn’t read the date',
  invalid_number: 'Couldn’t read the number',
  invalid_hex: 'Invalid color code',
  zero_minutes: 'Zero minutes',
  work_log_mismatch: 'Time total differs from the work log',
  extra_cover: 'Extra cover photo skipped',
  missing_photo: 'Couldn’t find the photo in the ZIP',
};

type Kind = GemsFlowKitMatch['kind'];
const names: Record<Kind, string> = { new: 'New kits', match: 'To review', imported: 'Imported' };

export function GemsFlowReview({
  data,
  library,
  accountId,
  onImport,
  onBack,
  busy = false,
}: Props) {
  const matches = useMemo(
    () => matchGemsFlowKits(data.kits, accountId, library),
    [data, accountId, library]
  );
  const initial = useMemo(
    () => planGemsFlowImport(matches, library, undefined, data),
    [matches, library, data]
  );
  const fields = useMemo(
    () =>
      new Map(
        initial.fill.map(({ kit, patch }) => [kit.itemId, additions(initial, kit.itemId, patch)])
      ),
    [initial]
  );
  const [choices, setChoices] = useState(new Map<string, GemsFlowChoice>());
  const [tab, setTab] = useState<Kind>(() =>
    initial.counts.match ? 'match' : initial.counts.new ? 'new' : 'imported'
  );
  const plan = useMemo(
    () => planGemsFlowImport(matches, library, choices, data),
    [matches, library, choices, data]
  );
  const [search, setSearch] = useState('');
  const query = search.trim().toLowerCase();
  const rows = matches.filter(row => row.kind === tab);
  const visible = rows.filter(
    ({ kit }) =>
      kit.title.toLowerCase().includes(query) || kit.company?.toLowerCase().includes(query)
  );
  const blocked = new Set(initial.tooLarge?.map(kit => kit.itemId));
  const selectable = rows.filter(({ kit }) => !blocked.has(kit.itemId));
  const matching = visible.filter(({ kit }) => !blocked.has(kit.itemId));
  const clear = matching.every(({ kit }) => choices.get(kit.itemId) !== 'skip');
  // A match can fit as added details but not as a separate kit, so follow the current choice.
  const tooLarge = new Set(plan.tooLarge?.map(kit => kit.itemId));
  const selected = selectable.filter(({ kit }) => choices.get(kit.itemId) !== 'skip').length;
  const count = plan.create.length + plan.fill.length;
  const [includeStock, setStock] = useState(true);
  const [includeColors, setColors] = useState(true);
  const lists = [
    ...(includeStock ? data.drillStock : []),
    ...(includeColors ? data.customColors : []),
  ];
  const label = count ? `${count} ${count === 1 ? 'kit' : 'kits'}` : '';
  const listLabel = lists.length
    ? `${lists.length} list ${lists.length === 1 ? 'entry' : 'entries'}`
    : '';
  const action = [label, listLabel].filter(Boolean).join(' and ');
  const zero = data.warnings.filter(w => w.code === 'zero_minutes').length;
  const other = data.warnings.length - zero;
  const tagged =
    plan.create.filter(kit => kit.tags.length).length +
    plan.fill.filter(({ patch }) => patch.tags?.length).length;
  let photos = 0;
  let sessions = 0;
  let minutes = 0;
  for (const group of plan.related.values()) {
    photos += group.photos.length;
    sessions += group.timeEntries.length;
    for (const entry of group.timeEntries) minutes += entry.minutes;
  }
  const duration = [
    minutes >= 60 && Math.floor(minutes / 60) + ' hr',
    minutes % 60 && (minutes % 60) + ' min',
  ]
    .filter(Boolean)
    .join(' ');
  function choose(ids: string[], choice: GemsFlowChoice) {
    setChoices(previous => {
      const next = new Map(previous);
      for (const id of ids) next.set(id, choice);
      return next;
    });
  }

  return (
    <section className="flex h-full flex-col gap-3">
      {count > 0 && (
        <div>
          <p>
            {photos} {photos === 1 ? 'photo' : 'photos'}
            {tagged > 0 && ' · ' + tagged + (tagged === 1 ? ' tagged kit' : ' tagged kits')}
          </p>
          {sessions > 0 && (
            <p>
              {sessions} {sessions === 1 ? 'session' : 'sessions'} ({duration})
            </p>
          )}
        </div>
      )}
      {data.drillStock.length > 0 && (
        <label className="flex min-h-11 items-center gap-2">
          <Checkbox
            disabled={busy}
            checked={includeStock}
            onCheckedChange={v => setStock(v === true)}
          />
          Spare drills ({data.drillStock.length})
        </label>
      )}
      {data.customColors.length > 0 && (
        <label className="flex min-h-11 items-center gap-2">
          <Checkbox
            disabled={busy}
            checked={includeColors}
            onCheckedChange={v => setColors(v === true)}
          />
          Custom colors ({data.customColors.length})
        </label>
      )}
      {plan.tooLarge && (
        <p role="status" className="ph-mask wrap-anywhere">
          {plan.tooLarge.length === 1
            ? 'One kit is too large to import. It will be skipped: '
            : plan.tooLarge.length + ' kits are too large to import. They will be skipped: '}
          {plan.tooLarge.map(kit => kit.title).join(', ')}. Each kit can have up to 1,000 colors,
          1,000 sessions, 100 photos, and 100 tags.
        </p>
      )}
      {count > 0 && zero > 0 && (
        <p role="status" className="text-muted-foreground text-sm">
          {zero === 1
            ? 'We’ll skip one session that lasted 0 minutes.'
            : zero + ' sessions lasted 0 minutes. They will be skipped.'}
        </p>
      )}
      {other > 0 && (
        <details>
          <summary className="cursor-pointer">
            {other} {other === 1 ? 'warning' : 'warnings'}
          </summary>
          <ul className="max-h-40 overflow-auto text-sm">
            {data.warnings
              .filter(w => w.code !== 'zero_minutes')
              .map((w, i) => (
                <li key={i}>
                  {[w.file, w.row && 'Row ' + w.row, w.column].filter(Boolean).join(', ')}:{' '}
                  {warningLabels[w.code]}
                </li>
              ))}
          </ul>
        </details>
      )}
      {data.kits.length > 0 && (
        <>
          <SegmentedControl<Kind>
            ariaLabel="Review kits"
            variant="glass"
            value={tab}
            onValueChange={value => {
              setTab(value);
              setSearch('');
            }}
            disabled={busy}
            buttonClassName="min-h-11 min-w-0 flex-1 whitespace-normal px-1 text-sm"
            options={(['new', 'match', 'imported'] as const).map(value => ({
              value,
              label: names[value] + ' (' + initial.counts[value] + ')',
            }))}
          />
          {tab === 'match' && rows.length > 0 && (
            <p className="text-sm">
              {rows.length === 1
                ? 'You have a kit with this title in your Library.'
                : 'You have kits with these titles in your Library.'}{' '}
              {fields.size > 0 &&
                (rows.length === 1
                  ? '“Add missing details” saves the details shown below to that kit.'
                  : '“Add missing details” saves the details shown below each title to the matching kit in your Library.')}
            </p>
          )}
          {tab === 'imported' && (
            <p className="text-sm">Kits you’ve already imported will be skipped.</p>
          )}
          {rows.length > 0 && (
            <div className="bg-background sticky top-0 z-10 shrink-0">
              <div className="relative">
                <Search
                  className="text-muted-foreground absolute top-3 left-3 size-5"
                  aria-hidden
                />
                <Input
                  className="ph-mask h-11 pl-10"
                  type="search"
                  aria-label="Search by kit or company"
                  placeholder="Search by kit or company"
                  value={search}
                  disabled={busy}
                  onChange={event => setSearch(event.target.value)}
                />
              </div>
              {tab === 'new' && selectable.length > 0 && (
                <div className="flex min-h-11 flex-wrap items-center justify-between text-sm">
                  <strong aria-live="polite">
                    {selected} of {selectable.length} selected
                  </strong>
                  {matching.length > 0 && (
                    <Button
                      type="button"
                      variant="link"
                      className="min-h-11 px-0"
                      disabled={busy}
                      onClick={() =>
                        choose(
                          matching.map(({ kit }) => kit.itemId),
                          clear ? 'skip' : 'new'
                        )
                      }
                    >
                      {clear ? 'Clear' : 'Select'}{' '}
                      {query
                        ? matching.length + (matching.length === 1 ? ' match' : ' matches')
                        : 'all'}
                    </Button>
                  )}
                </div>
              )}
            </div>
          )}
          <ul
            key={tab + query}
            className="ph-mask divide-border min-h-32 flex-1 divide-y overflow-y-auto overscroll-contain border-t"
          >
            {!visible.length && (
              <li className="py-4">{query ? 'No kits match your search.' : 'No kits here.'}</li>
            )}
            {visible.map(({ kit, libraryId }) => {
              const id = kit.itemId;
              const details = fields.get(id);
              const action = choices.get(id) ?? (details ? 'fill' : 'skip');
              return (
                <li key={id} className="flex flex-wrap items-start justify-between gap-2 py-3">
                  <div className="min-w-0 flex-[1_1_8rem] wrap-anywhere">
                    {details && !tooLarge.has(id) ? (
                      <details className="group">
                        <summary className="min-h-11 cursor-pointer">
                          <strong>{kit.title}</strong>
                          <span className="text-muted-foreground block text-sm group-open:hidden">
                            {details.map(([label]) => label).join(', ')}
                          </span>
                        </summary>
                        <dl className="mt-2 space-y-1 text-sm">
                          {details.map(([label, value]) => (
                            <div key={label}>
                              <dt className="text-muted-foreground">{label}</dt>
                              <dd>{value}</dd>
                            </div>
                          ))}
                        </dl>
                      </details>
                    ) : (
                      <strong>{kit.title}</strong>
                    )}
                    {tab === 'match' && libraryId && !busy && (
                      <a
                        href={`/projects/${encodeURIComponent(libraryId)}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`View ${kit.title} in your Library (opens in a new tab)`}
                        className="text-primary inline-flex min-h-11 items-center gap-1 text-sm underline underline-offset-4"
                      >
                        View kit in your Library
                        <ExternalLink aria-hidden="true" className="size-4" />
                      </a>
                    )}
                    <div className="text-muted-foreground text-sm">
                      {tooLarge.has(id)
                        ? 'Too large to import'
                        : tab === 'match'
                          ? details
                            ? null
                            : 'No missing details to add'
                          : tab === 'imported'
                            ? 'Already imported'
                            : kit.company}
                    </div>
                  </div>
                  {tab === 'match' && !blocked.has(id) && (
                    <div className="relative w-full min-w-0 sm:w-56">
                      <select
                        className="bg-background border-input h-11 w-full cursor-pointer appearance-none rounded-lg border pr-6 pl-2 text-sm"
                        aria-label={'Action for ' + kit.title}
                        value={action}
                        disabled={busy}
                        onChange={e => choose([id], e.target.value as GemsFlowChoice)}
                      >
                        {details && <option value="fill">Add missing details</option>}
                        <option value="skip">Skip this kit</option>
                        <option value="new">Import as a separate kit</option>
                      </select>
                      <ChevronDown
                        className="pointer-events-none absolute top-3.5 right-2 size-4"
                        aria-hidden
                      />
                    </div>
                  )}
                  {tab === 'new' && !blocked.has(id) && (
                    <div className="flex size-11 items-center justify-center">
                      <Checkbox
                        className="relative size-5 cursor-pointer after:absolute after:-inset-3"
                        aria-label={'Select ' + kit.title}
                        checked={choices.get(id) !== 'skip'}
                        disabled={busy}
                        onCheckedChange={v => choose([id], v === true ? 'new' : 'skip')}
                      />
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </>
      )}
      <div className="bg-background sticky bottom-0 flex shrink-0 flex-wrap items-center justify-between gap-2 border-t py-3">
        {plan.fill.length > 0 && (
          <span aria-live="polite" className="text-sm">
            {plan.create.length} new, {plan.fill.length}{' '}
            {plan.fill.length === 1 ? 'update' : 'updates'}
          </span>
        )}
        <Button
          type="button"
          variant="outline"
          className="min-h-11 flex-1 px-2"
          disabled={busy}
          onClick={onBack}
        >
          Back to imports
        </Button>
        {action && (
          <Button
            className="h-auto min-h-11 max-w-full min-w-0 flex-1 px-2 whitespace-normal sm:px-4"
            type="button"
            disabled={busy}
            onClick={() => onImport({ ...plan, lists, canImport: true })}
          >
            Import {action}
          </Button>
        )}
      </div>
    </section>
  );
}
