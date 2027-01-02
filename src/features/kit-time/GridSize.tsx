import { useState } from 'react';
import { ArrowRight } from 'lucide-react';
import type { Project } from '@/types/project';
import { KitButton, KitHero, KitSheet, NumberField } from './KitSheet';
import type { CanvasGrid } from './sections';

export function GridSize({
  project,
  close,
  cancel,
  save,
  pending,
}: {
  project: Project;
  close: () => void;
  cancel: () => void;
  save: (grid: CanvasGrid) => void;
  pending: boolean;
}) {
  const { width, height, canvasSections: grid } = project;
  const [columns, setColumns] = useState(String(grid?.cols ?? 4));
  const [lines, setLines] = useState(String(grid?.rows ?? 6));
  const [confirm, setConfirm] = useState(false);
  const cols = Number(columns);
  const rows = Number(lines);
  const valid =
    Number.isInteger(cols) &&
    cols >= 1 &&
    cols <= 26 &&
    Number.isInteger(rows) &&
    rows >= 1 &&
    rows <= 40;
  const total = cols * rows;
  const unchanged = grid?.cols === cols && grid.rows === rows;
  const label = unchanged
    ? 'Done'
    : grid?.done.length
      ? 'Continue'
      : grid
        ? 'Set grid'
        : 'Create grid';
  const apply = () => save({ cols, rows, done: [] });
  const back = () => setConfirm(false);

  if (confirm && grid)
    return (
      <KitSheet
        title="Replace this grid?"
        kit={project}
        close={close}
        cancel={back}
        pending={pending}
        footer={
          <>
            <KitButton variant="link" onClick={back} disabled={pending}>
              Go back
            </KitButton>
            <KitButton onClick={apply} disabled={pending}>
              Replace grid
            </KitButton>
          </>
        }
      >
        <div className="grid gap-3.5">
          <p>
            This clears {grid.done.length} completed{' '}
            {grid.done.length === 1 ? 'section' : 'sections'} and keeps your{' '}
            {(project.totalMinutes ?? 0) > 0 ? 'photos, notes and time.' : 'photos and notes.'}
          </p>
          <strong className="flex items-center gap-3">
            {grid.cols} × {grid.rows} <ArrowRight className="size-4" aria-hidden /> {cols} × {rows}
          </strong>
        </div>
      </KitSheet>
    );

  return (
    <KitSheet
      title={grid ? 'Grid size' : 'Set up canvas sections'}
      kit={project}
      close={close}
      cancel={cancel}
      pending={pending}
      onBack={grid ? cancel : undefined}
      footer={
        <>
          <KitButton variant="link" onClick={cancel} disabled={pending}>
            Cancel
          </KitButton>
          <KitButton
            disabled={!valid || pending}
            onClick={() => {
              if (unchanged) cancel();
              else if (grid?.done.length) setConfirm(true);
              else apply();
            }}
          >
            {label}
          </KitButton>
        </>
      }
    >
      <div className="grid gap-3.5">
        <KitHero kit={project}>{width && height ? width + ' × ' + height + ' cm' : null}</KitHero>
        <fieldset className="grid min-w-0 grid-cols-2 gap-3" disabled={pending}>
          <NumberField label="Columns" value={columns} change={setColumns} />
          <NumberField label="Rows" value={lines} change={setLines} />
        </fieldset>
        {valid ? (
          <div aria-live="polite">
            <strong>
              {total} {total === 1 ? 'section' : 'sections'}
            </strong>
            {width && height ? (
              <p className="text-muted-foreground text-sm">
                About {Number((width / cols).toFixed(1))} × {Number((height / rows).toFixed(1))} cm
                each
              </p>
            ) : null}
            <div
              aria-hidden
              className="border-primary/50 bg-primary/10 mx-auto mt-4 max-h-[240px] w-40 max-w-full border-r border-b"
              style={{
                aspectRatio: width && height ? width / height : cols / rows,
                backgroundImage:
                  'linear-gradient(to right, hsl(var(--primary) / .5) 1px, transparent 1px),linear-gradient(to bottom, hsl(var(--primary) / .5) 1px, transparent 1px)',
                backgroundSize: 100 / cols + '% ' + 100 / rows + '%',
              }}
            />
          </div>
        ) : (
          <p role="alert" className="text-destructive-text text-sm">
            Use 1 to 26 columns and 1 to 40 rows.
          </p>
        )}
      </div>
    </KitSheet>
  );
}
