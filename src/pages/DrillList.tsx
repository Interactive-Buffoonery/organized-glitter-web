import { usePostHog } from '@posthog/react';
import { AnalyticsEvent } from '@/services/analytics-events';
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronRight, Minus, Plus, Search } from 'lucide-react';
import { ManageListHeader, ManageListsLayout } from '@/components/manage-lists/ManageListsLayout';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useAuth } from '@/hooks/useAuth';
import { useAppReady } from '@/hooks/useAppReady';
import { queryKeys } from '@/hooks/queries/queryKeys';
import { drillLists, type DrillCollection } from '@/lib/drillLists';
import {
  listColors,
  saveColor,
  deleteColor,
  type DrillRow,
  type ColorValues,
} from '@/services/pocketbase/drillLists.service';

const types = [
  ['round', 'Round'],
  ['square', 'Square'],
  ['special', 'Special'],
  ['crystal_round', 'Crystal round'],
  ['crystal_square', 'Crystal square'],
  ['crystal_special', 'Crystal special'],
] as const;
const normalize = (value: string) => value.trim().toLowerCase();
type Props = { collection: DrillCollection; title: string };

export function DrillList(props: Props) {
  const { user } = useAuth();
  useAppReady();
  return (
    <ManageListsLayout>
      {user && <Inventory key={user.id + props.collection} account={user.id} {...props} />}
    </ManageListsLayout>
  );
}

function useColors(account: string, collection: DrillCollection, enabled = true) {
  return useQuery({
    queryKey: queryKeys.drillList(account, collection),
    queryFn: () => listColors(account, collection),
    enabled,
  });
}

function Inventory({ account, collection, title }: Props & { account: string }) {
  const [editing, edit] = useState<DrillRow | 'new'>();
  const [search, setSearch] = useState('');
  const [shape, setShape] = useState('all');
  const stock = collection === 'spare_drills';
  const { data: rows = [], isPending, isError, refetch } = useColors(account, collection);
  const canPick = stock && drillLists.some(list => list.collection === 'custom_colors');
  const colors = useColors(account, 'custom_colors', canPick);
  if (isPending) return <p role="status">Loading…</p>;
  if (isError)
    return (
      <p role="alert">
        Couldn’t load this list.{' '}
        <Button type="button" onClick={() => void refetch()}>
          Try again
        </Button>
      </p>
    );
  const custom = canPick ? colors.data?.filter(row => 'hex' in row) : undefined;
  if (editing)
    return (
      <ColorEditor
        account={account}
        rows={rows}
        collection={collection}
        custom={custom}
        row={editing === 'new' ? undefined : editing}
        close={saved => {
          edit(undefined);
          if (saved) {
            setSearch('');
            setShape('all');
          }
        }}
      />
    );
  const visible = rows
    .filter(
      row =>
        [row.code, row.name, 'catalog' in row ? row.catalog : '']
          .join(' ')
          .toLowerCase()
          .includes(normalize(search)) &&
        (shape === 'all' ||
          ('catalog' in row && types.some(([key]) => key === shape && row[key] > 0)))
    )
    .sort((a, b) => a.code.localeCompare(b.code, 'en', { numeric: true }));
  return (
    <>
      <ManageListHeader
        title={title}
        action={
          <Button type="button" onClick={() => edit('new')}>
            <Plus />
            Add color
          </Button>
        }
      />
      {rows.length > 0 && (
        <div className="mb-4 flex flex-col gap-2 sm:flex-row">
          <div className="bg-background border-input focus-within:border-primary flex h-12 flex-1 items-center rounded-md border-2 shadow-xs">
            <Search className="text-muted-foreground ml-3 size-4 shrink-0" aria-hidden />
            <Input
              type="search"
              value={search}
              onChange={e => setSearch(e.target.value)}
              aria-label="Search colors"
              placeholder="Search colors"
              className="h-11 flex-1 border-0 px-2 text-base shadow-none focus-visible:ring-0 md:text-base dark:bg-transparent"
            />
          </div>
          {stock && (
            <Select value={shape} onValueChange={setShape}>
              <SelectTrigger aria-label="Drill type" className="h-12 w-full sm:w-56">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All drill types</SelectItem>
                {types.map(([key, label]) => (
                  <SelectItem key={key} value={key}>
                    {label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        </div>
      )}
      {!visible.length && (
        <p className="text-muted-foreground text-sm">
          {rows.length
            ? 'No matching colors.'
            : stock
              ? 'No spare drills yet.'
              : 'No custom colors yet.'}
        </p>
      )}
      <ul className="divide-y">
        {visible.map(row => {
          const quantities =
            'catalog' in row
              ? types
                  .filter(([key]) => (shape === 'all' || key === shape) && row[key] > 0)
                  .map(([key, label]) => label + ' ' + row[key])
              : [];
          const hex =
            'hex' in row
              ? row.hex
              : normalize(row.catalog) === 'custom'
                ? custom?.find(color => normalize(color.code) === normalize(row.code))?.hex
                : undefined;
          return (
            <li key={row.id}>
              <button
                type="button"
                onClick={() => edit(row)}
                className="hover:bg-muted/50 flex w-full items-center gap-3 rounded-md px-2 py-3 text-left"
              >
                {hex && (
                  <span
                    className="size-8 shrink-0 rounded-full border"
                    style={{ backgroundColor: hex }}
                  />
                )}
                <span className="min-w-0 grow wrap-anywhere">
                  <span className="block font-medium">
                    {'catalog' in row && row.catalog + ' '}
                    {row.code}
                    {row.name && ' · ' + row.name}
                  </span>
                  <span className="text-muted-foreground text-sm">
                    {'hex' in row ? row.hex : quantities.join(' · ') || '0 bags'}
                  </span>
                </span>
                <ChevronRight className="size-4 shrink-0" />
              </button>
            </li>
          );
        })}
      </ul>
    </>
  );
}

function ColorEditor({
  account,
  rows,
  collection,
  row,
  custom,
  close,
}: {
  account: string;
  rows: DrillRow[];
  collection: DrillCollection;
  row?: DrillRow;
  custom?: DrillRow[];
  close: (saved: boolean) => void;
}) {
  const stock = collection === 'spare_drills';
  const [catalog, setCatalog] = useState(row && 'catalog' in row ? row.catalog : 'DMC');
  const [code, setCode] = useState(row?.code ?? '');
  const [name, setName] = useState(row?.name ?? '');
  const [hex, setHex] = useState(row && 'hex' in row ? row.hex : '#AF3375');
  const [amounts, setAmounts] = useState(() =>
    Object.fromEntries(types.map(([key]) => [key, String(row && 'catalog' in row ? row[key] : 0)]))
  );
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState('');
  const client = useQueryClient();
  const posthog = usePostHog();
  function track(values: ColorValues | null, status: 'success' | 'failed') {
    posthog.capture(AnalyticsEvent.DRILL_LIST_CHANGE, {
      list: collection,
      action: values === null ? 'delete' : row ? 'edit' : 'create',
      status,
    });
  }
  const mutation = useMutation({
    mutationFn: async (values: ColorValues | null) => {
      if (values) await saveColor(account, collection, values, row?.id);
      else if (row) await deleteColor(account, collection, row.id);
    },
    onSuccess: async (_, values) => {
      track(values, 'success');
      await client.invalidateQueries({ queryKey: queryKeys.drillList(account, collection) });
      close(true);
    },
    onError: (_, values) => {
      track(values, 'failed');
      setError('Couldn’t save your changes. Please try again.');
    },
  });
  const title = stock
    ? row
      ? 'Edit spare drills'
      : 'Add spare drills'
    : row
      ? 'Edit custom color'
      : 'Add custom color';
  return (
    <form
      className="max-w-lg space-y-4"
      onSubmit={e => {
        e.preventDefault();
        if (confirm || mutation.isPending) return;
        if (!code.trim() || (stock && !catalog.trim()))
          return setError(stock ? 'Enter a catalog and code.' : 'Enter a code.');
        if (
          rows.some(
            other =>
              other.id !== row?.id &&
              normalize(other.code) === normalize(code) &&
              (!('catalog' in other) || normalize(other.catalog) === normalize(catalog))
          )
        )
          return setError('This code is already in your list.');
        const color = { code: code.trim(), name: name.trim() };
        mutation.mutate(
          stock
            ? {
                ...color,
                catalog: catalog.trim(),
                round: Number(amounts.round),
                square: Number(amounts.square),
                special: Number(amounts.special),
                crystal_round: Number(amounts.crystal_round),
                crystal_square: Number(amounts.crystal_square),
                crystal_special: Number(amounts.crystal_special),
              }
            : { ...color, hex: hex.toUpperCase() }
        );
      }}
    >
      <ManageListHeader title={title} />
      <fieldset disabled={mutation.isPending} className="min-w-0 space-y-3">
        {!row && !!custom?.length && (
          <Select
            value={
              catalog === 'Custom'
                ? (custom.find(c => c.code === code && c.name === name)?.id ?? '')
                : ''
            }
            onValueChange={id => {
              const color = custom.find(c => c.id === id);
              if (color) {
                setCode(color.code);
                setName(color.name);
                setCatalog('Custom');
              }
            }}
          >
            <SelectTrigger aria-label="Use a custom color">
              <SelectValue placeholder="Use a custom color" />
            </SelectTrigger>
            <SelectContent>
              {custom.map(c => (
                <SelectItem value={c.id} key={c.id}>
                  {c.code} {c.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
        <div className="flex gap-3">
          {stock && (
            <label htmlFor="color-catalog" className="min-w-0 flex-1">
              Catalog
              <Input
                id="color-catalog"
                required
                maxLength={200}
                value={catalog}
                onChange={e => setCatalog(e.target.value)}
              />
            </label>
          )}
          <label htmlFor="color-code" className="min-w-0 flex-1">
            Code
            <Input
              id="color-code"
              required
              maxLength={200}
              value={code}
              onChange={e => setCode(e.target.value)}
            />
          </label>
        </div>
        <label htmlFor="color-name" className="block">
          Color name
          <Input
            id="color-name"
            maxLength={200}
            value={name}
            onChange={e => setName(e.target.value)}
          />
        </label>
        {stock ? (
          <fieldset className="divide-y">
            <legend className="font-medium">Bags</legend>
            {types.map(([key, label]) => {
              const amount = Number(amounts[key]);
              function change(value: string) {
                setAmounts(prev => ({ ...prev, [key]: value }));
              }
              return (
                <div key={key} className="flex items-center justify-between gap-1 py-1">
                  <label htmlFor={key} className="text-sm">
                    {label}
                  </label>
                  <div className="flex items-center">
                    <Button
                      variant="ghost"
                      size="icon"
                      type="button"
                      aria-label={'Decrease ' + label}
                      disabled={!amount}
                      onClick={() => change(String(Math.max(0, amount - 1)))}
                    >
                      <Minus />
                    </Button>
                    <Input
                      className="w-18 px-1 text-center"
                      type="number"
                      step="any"
                      min="0"
                      inputMode="decimal"
                      required
                      id={key}
                      value={amounts[key]}
                      onChange={e => change(e.target.value)}
                    />
                    <Button
                      variant="ghost"
                      size="icon"
                      type="button"
                      aria-label={'Increase ' + label}
                      onClick={() => change(String(amount + 1))}
                    >
                      <Plus />
                    </Button>
                  </div>
                </div>
              );
            })}
          </fieldset>
        ) : (
          <div className="flex gap-4">
            <label htmlFor="color-swatch">
              Swatch
              <Input
                id="color-swatch"
                type="color"
                className="w-16 p-1"
                value={/^#[0-9a-f]{6}$/i.test(hex) ? hex : '#ffffff'}
                onChange={e => setHex(e.target.value.toUpperCase())}
              />
            </label>
            <label htmlFor="color-hex">
              Hex
              <Input
                id="color-hex"
                value={hex}
                maxLength={7}
                placeholder="#AF3375"
                pattern="#[0-9a-fA-F]{6}"
                onChange={e => setHex(e.target.value)}
              />
            </label>
          </div>
        )}
        {error && (
          <p role="alert" className="text-destructive">
            {error}
          </p>
        )}
        {confirm ? (
          <div className="space-y-3">
            <p>Delete {row?.code} from this list?</p>
            <Button type="button" variant="outline" onClick={() => setConfirm(false)}>
              Cancel
            </Button>{' '}
            <Button type="button" variant="destructive" onClick={() => mutation.mutate(null)}>
              Delete color
            </Button>
          </div>
        ) : (
          <div className="flex flex-wrap justify-end gap-2">
            {row && (
              <Button
                type="button"
                className="text-destructive mr-auto"
                variant="ghost"
                onClick={() => setConfirm(true)}
              >
                Delete
              </Button>
            )}
            <Button type="button" variant="outline" onClick={() => close(false)}>
              Cancel
            </Button>
            <Button type="submit">Save</Button>
          </div>
        )}
      </fieldset>
    </form>
  );
}
