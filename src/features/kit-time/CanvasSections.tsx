import { useRef, useState, type ReactNode, type RefObject } from 'react';
import { ChevronRight, Grid2X2, Undo2 } from 'lucide-react';
import { useGridWrite } from '@/hooks/mutations/useKitTracking';
import { captureSessionIdentity, isCurrentSessionIdentity } from '@/services/auth/sessionIdentity';
import type { Project } from '@/types/project';
import { GridSize } from './GridSize';
import { KitButton, KitHero, KitSheet } from './KitSheet';
import { restoreKitControl } from './restoreKitControl';
import { SectionBoard } from './SectionBoard';
import { sectionProgress, type CanvasGrid } from './sections';
import { durationWords } from './session';

type Props = {
  project: Project;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  actionsRef: RefObject<HTMLButtonElement | null>;
};
type Undo = { previous: CanvasGrid; revision: number; cell?: string; label: string };

export function CanvasSections({ project, open, onOpenChange, actionsRef }: Props) {
  const [page, setPage] = useState<'map' | 'size' | 'estimate'>('map');
  const [last, setLast] = useState<Undo>();
  const summaryButton = useRef<HTMLButtonElement>(null);
  const mutation = useGridWrite(project);
  const pending = mutation.isPending;
  const grid = project.canvasSections;
  const undo = last?.revision === project.revision ? last : undefined;
  const map = () => setPage('map');
  const close = () => {
    map();
    onOpenChange(false);
    restoreKitControl(summaryButton.current ?? actionsRef.current);
  };

  function save(next: CanvasGrid, cell?: string, reverting = false) {
    if (pending) return;
    mutation.mutate(
      { grid: next, identity: captureSessionIdentity() },
      {
        onSuccess: ({ saved, identity }) => {
          if (!isCurrentSessionIdentity(identity)) return;
          setLast(
            !grid || reverting
              ? undefined
              : {
                  previous: grid,
                  revision: saved.revision,
                  cell,
                  label: cell
                    ? cell + (grid.done.includes(cell) ? ' reopened' : ' completed')
                    : 'Grid changed',
                }
          );
          map();
        },
      }
    );
  }

  if (!grid)
    return open ? (
      <GridSize project={project} close={close} cancel={close} save={save} pending={pending} />
    ) : null;

  const { rows, cols, done } = grid;
  const count = done.length;
  const total = rows * cols;
  const logged = project.totalMinutes ?? 0;
  const { percent, left } = sectionProgress(total, count, logged);
  const summary = count + ' of ' + total;
  return (
    <>
      <KitButton
        ref={summaryButton}
        variant="link"
        aria-label={'Canvas sections, ' + summary}
        className="border-border/75 mt-2 min-h-[50px] w-full flex-wrap justify-between rounded-none border-t pt-1.5 pb-0 text-[15px] max-[365px]:mt-0 max-[365px]:text-sm"
        onClick={() => onOpenChange(true)}
      >
        <span className="flex items-center gap-1.5">
          <Grid2X2 aria-hidden />
          Canvas sections
        </span>
        <span className="text-foreground flex items-center gap-1.5 text-sm font-medium max-[360px]:text-[13px]">
          {summary}
          <ChevronRight aria-hidden />
        </span>
      </KitButton>
      {open &&
        (page === 'size' ? (
          <GridSize
            key={project.revision}
            project={project}
            close={close}
            cancel={map}
            save={save}
            pending={pending}
          />
        ) : page === 'estimate' && left !== null && count < total ? (
          <Estimate
            project={project}
            count={count}
            total={total}
            left={left}
            close={close}
            back={map}
          />
        ) : (
          <KitSheet
            title="Canvas sections"
            kit={project}
            close={close}
            pending={pending}
            footer={
              <>
                <KitButton variant="link" disabled={pending} onClick={() => setPage('size')}>
                  Edit grid
                </KitButton>
                {undo && (
                  <KitButton
                    variant="link"
                    className="ml-2 max-[355px]:ml-1"
                    disabled={pending}
                    aria-label={'Undo ' + undo.label}
                    onClick={() => save(undo.previous, undefined, true)}
                  >
                    <Undo2 aria-hidden />
                    {undo.cell ? 'Undo ' + undo.cell : 'Undo'}
                  </KitButton>
                )}
                <KitButton className="ml-auto" onClick={close} disabled={pending}>
                  Done
                </KitButton>
              </>
            }
          >
            <div className="grid grid-cols-1 gap-3.5 [@media(max-height:670px)]:gap-2.5">
              <div
                className="flex items-center justify-between gap-2"
                aria-live="polite"
                aria-atomic="true"
              >
                <KitHero kit={project}>{summary} complete</KitHero>
                <span className="text-[22px] font-semibold tracking-[-.03em] tabular-nums">
                  {percent}%
                </span>
              </div>
              <SectionBoard
                key={rows + '-' + cols}
                grid={grid}
                pending={pending}
                toggle={cell =>
                  save(
                    {
                      ...grid,
                      done: done.includes(cell)
                        ? done.filter(code => code !== cell)
                        : [...done, cell],
                    },
                    cell
                  )
                }
              />
              {(logged > 0 || count === total) && (
                <div className="text-muted-foreground -mt-1.5 -mb-2 flex min-h-[46px] flex-wrap items-center justify-between gap-1.5 text-sm">
                  {count === total ? (
                    <>
                      <span>All sections complete</span>
                      {logged > 0 && <span>{durationWords(logged)} logged</span>}
                    </>
                  ) : left === null ? (
                    <p>Complete a section to estimate the time left.</p>
                  ) : (
                    <KitButton
                      variant="link"
                      className="text-muted-foreground w-full flex-wrap justify-between py-1 text-[15px] font-medium max-[355px]:text-sm"
                      onClick={() => setPage('estimate')}
                    >
                      <span>
                        <span className="sr-only">Time estimate, </span>
                        {remaining(total - count)}
                      </span>
                      <span className="text-link inline-flex items-center gap-1 font-semibold">
                        <TimeLeft minutes={left} />
                        <ChevronRight aria-hidden />
                      </span>
                    </KitButton>
                  )}
                </div>
              )}
            </div>
          </KitSheet>
        ))}
    </>
  );
}

function remaining(n: number) {
  return n + (n === 1 ? ' section left' : ' sections left');
}

function pace(minutes: number) {
  return minutes < 1 ? 'under a minute' : durationWords(minutes);
}

function TimeLeft({ minutes }: { minutes: number }) {
  return (
    <span className="grid text-right">
      <span>About {pace(minutes)}</span>
      <span className="text-muted-foreground text-[13px] leading-tight font-normal">
        at current average rate
      </span>
    </span>
  );
}

function Estimate({
  project,
  count,
  total,
  left,
  close,
  back,
}: {
  project: Project;
  count: number;
  total: number;
  left: number;
  close: () => void;
  back: () => void;
}) {
  const logged = project.totalMinutes ?? 0;
  const line = (name: string, value: ReactNode) => (
    <div className="flex flex-wrap items-start justify-between gap-2">
      <dt className="text-muted-foreground">{name}</dt>
      <dd className="font-semibold">{value}</dd>
    </div>
  );
  return (
    <KitSheet title="Time estimate" kit={project} onBack={back} close={close}>
      <div className="grid gap-3.5">
        <KitHero kit={project}>{durationWords(logged)} logged</KitHero>
        <dl className="border-border/75 grid gap-3.5 border-t pt-[18px] pb-1.5">
          {line('Sections complete', count + ' of ' + total)}
          {line('Average per section', pace(Math.round(logged / count)))}
          {line('Sections left', total - count)}
          {line('Time left', <TimeLeft minutes={left} />)}
        </dl>
      </div>
    </KitSheet>
  );
}
