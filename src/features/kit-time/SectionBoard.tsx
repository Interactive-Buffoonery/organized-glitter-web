import { Fragment, useState, type KeyboardEvent } from 'react';
import { Check } from 'lucide-react';
import type { CanvasGrid } from './sections';

const axis =
  'sticky z-10 grid min-h-[23px] place-items-center bg-card text-muted-foreground text-sm font-[550] ring-[3px] ring-card';

function name(column: number, row: number) {
  return String.fromCharCode(65 + column) + (row + 1);
}

export function SectionBoard({
  grid,
  pending,
  toggle,
}: {
  grid: CanvasGrid;
  pending: boolean;
  toggle: (cell: string) => void;
}) {
  const { rows, cols } = grid;
  const marked = new Set(grid.done);
  const [focused, setFocused] = useState('A1');

  function navigate(event: KeyboardEvent<HTMLButtonElement>, c: number, r: number) {
    const move: Record<string, [number, number]> = {
      ArrowDown: [c, r + 1],
      ArrowUp: [c, r - 1],
      ArrowRight: [c + 1, r],
      ArrowLeft: [c - 1, r],
      Home: [0, r],
      End: [cols - 1, r],
    };
    const next = move[event.key];
    if (!next) return;
    event.preventDefault();
    const [x, y] = next;
    if (x >= 0 && x < cols && y >= 0 && y < rows) {
      event.currentTarget.parentElement
        ?.querySelector<HTMLButtonElement>('[data-section="' + name(x, y) + '"]')
        ?.focus();
    }
  }

  return (
    <div
      role="group"
      aria-label={cols + ' columns and ' + rows + ' rows'}
      className="relative -mx-[3px] max-h-[min(56dvh,490px)] scroll-pt-8 scroll-pr-1.5 scroll-pb-1.5 scroll-pl-[38px] overflow-auto overscroll-contain rounded-md p-1 [@media(max-height:670px)]:max-h-[max(145px,calc(100dvh-295px))]"
    >
      <div
        className="grid w-full gap-[5px]"
        style={{
          gridTemplateColumns: '26px repeat(' + cols + ', minmax(44px, 1fr))',
          minWidth: cols * 49 + 26,
        }}
      >
        <span aria-hidden className={axis + ' top-0 left-0 z-20'} />
        {Array.from({ length: cols }, (_, c) => (
          <span key={c} aria-hidden className={axis + ' top-0'}>
            {String.fromCharCode(65 + c)}
          </span>
        ))}
        {Array.from({ length: rows }, (_, r) => (
          <Fragment key={r}>
            <span aria-hidden className={axis + ' left-0'}>
              {r + 1}
            </span>
            {Array.from({ length: cols }, (_, c) => {
              const cell = name(c, r);
              const done = marked.has(cell);
              return (
                <button
                  type="button"
                  key={cell}
                  aria-label={'Section ' + cell}
                  aria-pressed={done}
                  data-section={cell}
                  tabIndex={cell === focused ? 0 : -1}
                  aria-disabled={pending}
                  onFocus={() => setFocused(cell)}
                  onKeyDown={event => navigate(event, c, r)}
                  onClick={() => {
                    if (!pending) toggle(cell);
                  }}
                  className="border-border bg-card text-link hover:bg-primary/5 focus-visible:ring-ring aria-pressed:border-primary/38 aria-pressed:bg-primary/14 grid h-[clamp(44px,7.5dvh,56px)] min-w-11 touch-manipulation place-items-center rounded-[7px] border focus-visible:ring-2 focus-visible:outline-none [@media(max-height:670px)]:h-11"
                >
                  {done && <Check className="size-5" strokeWidth={2.5} aria-hidden />}
                </button>
              );
            })}
          </Fragment>
        ))}
      </div>
    </div>
  );
}
