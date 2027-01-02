import { useMemo, useState, useRef } from 'react';
import { useQuery, useQueryClient, useMutation } from '@tanstack/react-query';
import { ChevronRight, Plus, Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { DetailSheet } from '@/components/shared/DetailSheet';
import { queryKeys } from '@/hooks/queries/queryKeys';
import { betaFeature } from '@/lib/releaseFeatures';
import { listColors } from '@/services/pocketbase/drillLists.service';
import {
  deleteKitColor,
  listKitColors,
  saveKitColor,
  type ChartFields,
} from '@/services/pocketbase/kitColors.service';
import type { KitColorsResponse, SpareDrillsResponse } from '@/types/pocketbase.types';
import type { Project } from '@/types/project';
import { bags, colorKey, dmc, normalize, shapeName, shapes, spareBags } from './chart';
import { ColorPicker } from './ColorPicker';
import { DeleteColor } from './DeleteColor';

type Kit = Pick<Project, 'userId' | 'id' | 'title' | 'drillShape'>;
type Swatch = (typeof dmc)[number];
const selectStyle =
  'border-input bg-background h-11 w-full min-w-0 rounded-lg border px-2 text-base font-normal';
export default function KitChart({ project }: { project: Kit }) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const { userId, id } = project;
  const chart = useQuery({
    queryKey: queryKeys.projects.colors(userId, id),
    queryFn: ({ signal }) => listKitColors(userId, id, signal),
  });
  const count = chart.data?.length;
  return (
    <section>
      <button
        type="button"
        ref={trigger}
        className="flex min-h-11 w-full items-center gap-2 text-left"
        onClick={() => setOpen(true)}
      >
        <span className="grow font-semibold">Color chart</span>
        <span className="text-sm">
          {count === undefined
            ? ''
            : count === 0
              ? 'Add color'
              : count === 1
                ? '1 color'
                : count + ' colors'}
        </span>
        <ChevronRight className="size-4" aria-hidden />
      </button>
      {open && (
        <ChartSheet
          project={project}
          rows={chart.data}
          failed={chart.isError}
          retry={() => void chart.refetch()}
          close={() => setOpen(false)}
          restore={() => trigger.current?.focus()}
        />
      )}
    </section>
  );
}
function ChartSheet({
  project,
  rows,
  failed,
  retry,
  close,
  restore,
}: {
  project: Kit;
  rows?: KitColorsResponse[];
  failed: boolean;
  retry: () => void;
  close: () => void;
  restore: () => void;
}) {
  const [editing, edit] = useState<KitColorsResponse | 'new'>();
  const [q, search] = useState('');
  const [filter, select] = useState('All colors');
  const account = project.userId;
  const client = useQueryClient();
  const custom = useQuery({
    queryKey: queryKeys.drillList(account, 'custom_colors'),
    queryFn: () => listColors(account, 'custom_colors'),
    enabled: betaFeature('og-custom-colors'),
  });
  const spares = useQuery({
    queryKey: queryKeys.drillList(account, 'spare_drills'),
    queryFn: () => listColors(account, 'spare_drills'),
    enabled: betaFeature('og-spare-drills'),
  });
  const stock = spares.data?.filter((row): row is SpareDrillsResponse => 'catalog' in row) ?? [];
  const palette = useMemo(() => {
    const map = new Map(dmc.map(item => [colorKey(item), item]));
    for (const row of custom.data ?? []) {
      if ('hex' in row) {
        const item = { catalog: 'Custom', code: row.code, name: row.name, hex: row.hex };
        map.set(colorKey(item), item);
      }
    }
    for (const row of rows ?? []) {
      if (!map.has(colorKey(row)))
        map.set(colorKey(row), { catalog: row.catalog, code: row.code, name: row.name, hex: '' });
    }
    return map;
  }, [rows, custom.data]);
  async function updateChart(id: string, saved?: KitColorsResponse) {
    const key = queryKeys.projects.colors(account, project.id);
    await client.cancelQueries({ queryKey: key });
    client.setQueryData<KitColorsResponse[]>(key, old => {
      const remaining = (old ?? []).filter(row => row.id !== id);
      return saved ? [...remaining, saved] : remaining;
    });
    void client.invalidateQueries({ queryKey: key });
    showAllColors();
  }
  function showAllColors() {
    edit(undefined);
    search('');
    select('All colors');
  }
  const save = useMutation({
    mutationFn: ({ fields, id }: { fields: ChartFields; id?: string }) =>
      saveKitColor(account, project.id, fields, id),
    onSuccess: saved => updateChart(saved.id, saved),
  });
  const remove = useMutation({
    mutationFn: (row: KitColorsResponse) => deleteKitColor(account, row),
    onSuccess: (deleted, row) =>
      deleted
        ? updateChart(row.id)
        : client.invalidateQueries({ queryKey: queryKeys.projects.colors(account, project.id) }),
  });
  const busy = save.isPending || remove.isPending;
  const visible = (rows ?? [])
    .filter(
      row =>
        (filter === 'All colors' ||
          (filter === 'Short on bags' && row.bags_short > 0) ||
          shapeName(row.drill_type) === filter) &&
        normalize(
          [row.catalog, row.code, row.symbol, row.name, palette.get(colorKey(row))?.name].join(' ')
        ).includes(normalize(q))
    )
    .sort(
      (a, b) =>
        b.bags_short - a.bags_short || a.code.localeCompare(b.code, undefined, { numeric: true })
    );
  const title = editing ? (editing === 'new' ? 'Add color' : 'Edit color') : 'Color chart';
  return (
    <DetailSheet
      open
      fill
      wide
      title={title}
      description={project.title}
      onOpenChange={next => {
        if (!next) close();
      }}
      onEscapeKeyDown={event => {
        if (
          event.target instanceof HTMLInputElement &&
          event.target.hasAttribute('data-color-search')
        ) {
          event.preventDefault();
        }
      }}
      dismissible={!busy}
      showCloseButton={!busy}
      onCloseAutoFocus={e => {
        e.preventDefault();
        restore();
      }}
    >
      {failed && !rows ? (
        <p role="alert">
          Couldn’t load the color chart.{' '}
          <Button type="button" variant="link" onClick={retry}>
            Try again
          </Button>
        </p>
      ) : !rows ? (
        <p role="status">Loading colors…</p>
      ) : editing ? (
        <Editor
          row={editing === 'new' ? undefined : editing}
          rows={rows}
          shape={project.drillShape}
          palette={palette}
          stock={stock}
          saving={busy}
          deleteAction={
            editing !== 'new' && (
              <DeleteColor
                row={editing}
                title={project.title}
                pending={remove.isPending}
                failed={remove.isError}
                onDelete={() => remove.mutate(editing)}
                changed={remove.data === false}
                back={showAllColors}
                reset={remove.reset}
              />
            )
          }
          failed={save.isError}
          cancel={() => edit(undefined)}
          submit={fields => save.mutate({ fields, id: editing === 'new' ? undefined : editing.id })}
        />
      ) : (
        <div className="ph-mask">
          <div className="mb-4 flex items-center justify-between gap-2">
            <div className="min-w-0 wrap-anywhere">
              {project.title}
              <div className="text-muted-foreground text-sm">
                {rows.length} {rows.length === 1 ? 'color' : 'colors'}
              </div>
            </div>
            <Button
              type="button"
              className="min-h-11"
              onClick={() => {
                save.reset();
                edit('new');
              }}
            >
              <Plus />
              Add color
            </Button>
          </div>
          {!!rows.length && (
            <>
              <div className="mb-2 flex flex-col gap-2 sm:flex-row">
                <div className="bg-background border-input focus-within:border-primary flex h-12 min-w-0 grow items-center rounded-md border-2 shadow-xs">
                  <Search aria-hidden className="text-muted-foreground ml-3 size-4 shrink-0" />
                  <Input
                    type="search"
                    aria-label="Search colors"
                    placeholder="Search colors"
                    className="h-11 flex-1 border-0 px-2 text-base shadow-none focus-visible:ring-0 md:text-base dark:bg-transparent"
                    value={q}
                    onChange={e => search(e.target.value)}
                  />
                </div>
                <select
                  aria-label="Show colors"
                  className={selectStyle + ' h-12 sm:w-56'}
                  value={filter}
                  onChange={e => select(e.target.value)}
                >
                  {[
                    'All colors',
                    'Short on bags',
                    ...new Set(rows.map(r => shapeName(r.drill_type)).filter(Boolean)),
                  ].map(value => (
                    <option key={value}>{value}</option>
                  ))}
                </select>
              </div>
              {!visible.length && <p>No matching colors.</p>}
              <ul className="divide-y">
                {visible.map(row => {
                  const swatch = palette.get(colorKey(row));
                  const spare = spareBags(row, stock);
                  return (
                    <li key={row.id}>
                      <button
                        type="button"
                        className="hover:bg-muted flex w-full items-center gap-2 py-3 text-left"
                        onClick={() => {
                          save.reset();
                          edit(row);
                        }}
                      >
                        <span
                          className="grid size-8 shrink-0 place-items-center rounded-full border"
                          style={{ backgroundColor: swatch?.hex }}
                        >
                          {row.symbol && (
                            <span className="rounded bg-white/90 px-0.5 text-sm font-semibold text-black">
                              {row.symbol}
                            </span>
                          )}
                        </span>
                        <span className="min-w-0 grow wrap-anywhere">
                          <strong>
                            {row.catalog} {row.code}
                          </strong>
                          <span className="text-muted-foreground block text-sm">
                            {[row.name || swatch?.name, shapeName(row.drill_type)]
                              .filter(Boolean)
                              .join(', ')}
                          </span>
                        </span>
                        <span className="max-w-[40%] text-right text-sm tabular-nums">
                          {row.bags_required > 0 && bags(row.bags_required) + ' needed'}
                          {row.bags_short > 0 && (
                            <>
                              <strong className="text-primary block">
                                {bags(row.bags_short)} short
                              </strong>
                              {spare !== undefined && (
                                <span className="text-muted-foreground block">
                                  {bags(spare)} spare
                                </span>
                              )}
                            </>
                          )}
                        </span>
                        <ChevronRight className="size-4 shrink-0" aria-hidden />
                      </button>
                    </li>
                  );
                })}
              </ul>
            </>
          )}
          <p className="text-muted-foreground mt-6 text-xs">
            DMC color estimates adapted from{' '}
            <a
              className="underline"
              href="https://github.com/makebead/craft-color-codes"
              target="_blank"
              rel="noreferrer"
            >
              MakeBead
            </a>{' '}
            (
            <a
              className="underline"
              href="https://creativecommons.org/licenses/by/4.0/"
              target="_blank"
              rel="noreferrer"
            >
              CC BY 4.0
            </a>
            ).
          </p>
        </div>
      )}
    </DetailSheet>
  );
}

function Editor({
  row,
  rows,
  shape,
  palette,
  stock,
  deleteAction,
  saving,
  failed,
  cancel,
  submit,
}: {
  row?: KitColorsResponse;
  rows: KitColorsResponse[];
  shape?: string;
  palette: Map<string, Swatch>;
  stock: SpareDrillsResponse[];
  deleteAction: React.ReactNode;
  saving: boolean;
  failed: boolean;
  cancel: () => void;
  submit: (fields: ChartFields) => void;
}) {
  const [key, pick] = useState(row ? colorKey(row) : '');
  const [type, change] = useState(shapeName(row?.drill_type ?? shape ?? ''));
  const [error, setError] = useState('');
  const color = palette.get(key);
  const spare = color ? spareBags({ ...color, drill_type: type }, stock) : undefined;
  return (
    <form
      className="ph-mask"
      onSubmit={e => {
        e.preventDefault();
        if (!color || saving) return;
        if (
          rows.some(
            other =>
              other.id !== row?.id &&
              colorKey(other) === key &&
              shapeName(other.drill_type) === type
          )
        ) {
          setError('This color and drill type are already on the chart.');
          return;
        }
        const values = new FormData(e.currentTarget);
        const unchanged = row && colorKey(row) === key;
        submit({
          catalog: unchanged ? row.catalog : color.catalog,
          code: unchanged ? row.code : color.code,
          name: unchanged ? row.name : color.name,
          symbol: String(values.get('symbol')).trim(),
          drill_type: type === shapeName(row?.drill_type ?? '') ? (row?.drill_type ?? '') : type,
          bags_required: Number(values.get('required')),
          bags_short: Number(values.get('short')),
          color_problem: String(values.get('notes')).trim(),
        });
      }}
    >
      <fieldset disabled={saving} className="grid min-w-0 gap-4 text-sm font-medium">
        <ColorPicker
          palette={palette}
          color={color}
          onPick={id => {
            pick(id);
            setError('');
          }}
        />
        <label htmlFor="kit-chart-symbol">
          Symbol
          <Input
            className="h-11"
            id="kit-chart-symbol"
            name="symbol"
            maxLength={4}
            defaultValue={row?.symbol}
          />
        </label>
        <label>
          Drill type
          <select
            className={selectStyle}
            required={!row || !!row.drill_type}
            value={type}
            onChange={e => {
              change(e.target.value);
              setError('');
            }}
          >
            <option value="">Choose a drill type</option>
            {[...new Set([...shapes, shapeName(row?.drill_type ?? shape ?? '')])]
              .filter(Boolean)
              .map(name => (
                <option key={name}>{name}</option>
              ))}
          </select>
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label htmlFor="kit-chart-required">
            Bags needed
            <Input
              className="h-11"
              id="kit-chart-required"
              name="required"
              type="number"
              inputMode="decimal"
              min="0"
              step="any"
              required
              defaultValue={row?.bags_required}
            />
          </label>
          <label htmlFor="kit-chart-short">
            Bags short
            <Input
              className="h-11"
              id="kit-chart-short"
              name="short"
              type="number"
              inputMode="decimal"
              min="0"
              step="any"
              defaultValue={row?.bags_short ?? 0}
            />
          </label>
        </div>
        {spare !== undefined && <p>{bags(spare)} in Spare drills</p>}
        <label htmlFor="kit-chart-notes">
          Notes
          <Textarea
            id="kit-chart-notes"
            name="notes"
            maxLength={2000}
            defaultValue={row?.color_problem}
          />
        </label>
        {(error || failed) && <p role="alert">{error || 'Couldn’t save this color. Try again.'}</p>}
        <div className="flex justify-between border-t pt-4">
          <Button type="button" variant="outline" onClick={cancel}>
            Cancel
          </Button>
          <Button type="submit">Save</Button>
        </div>
        {deleteAction}
      </fieldset>
    </form>
  );
}
