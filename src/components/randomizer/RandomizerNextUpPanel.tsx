import { useState } from 'react';
import { Link } from 'react-router-dom';
import { move } from '@dnd-kit/helpers';
import { DragDropProvider } from '@dnd-kit/react';
import { useSortable } from '@dnd-kit/react/sortable';
import { ArrowDown, ArrowUp, GripVertical, ImageIcon, Pin, PinOff } from 'lucide-react';
import { PrivateFileImage } from '@/components/image/PrivateFileImage';
import { SectionHeading } from '@/components/shared/Section';
import { nextUpKey } from '@/features/randomizer/nextUp';
import { feedback } from '@/preview/mobile';
import { RANDOMIZER_TARGET_TYPE_LABELS, type RandomizerTarget } from '@/types/randomizer';

type Props = {
  items: RandomizerTarget[];
  spinKeys?: Set<string>;
  onClear: (target: RandomizerTarget) => void;
  onReorder?: (keys: string[]) => void;
  isSaving: boolean;
  failed: boolean;
  onRetry: () => void;
};

export function RandomizerNextUpPanel({
  items,
  spinKeys,
  onClear,
  onReorder,
  isSaving,
  failed,
  onRetry,
}: Props) {
  const [editing, setEditing] = useState(false);
  const keys = items.map(nextUpKey);
  const canMove = Boolean(onReorder) && keys.length > 1;
  return (
    <section aria-labelledby="randomizer-next-up">
      <div className="flex min-h-11 items-center justify-between">
        <SectionHeading id="randomizer-next-up" className="m-0 flex items-center gap-2">
          <Pin aria-hidden className="size-4 rotate-12" />
          Next up
        </SectionHeading>
        {canMove && (
          <button
            type="button"
            className="text-link min-h-11 px-2 text-sm font-semibold"
            onClick={() => setEditing(!editing)}
          >
            {editing ? 'Done' : 'Reorder'}
          </button>
        )}
      </div>
      {failed ? (
        <p role="alert" className="text-sm">
          Could not load Next up.{' '}
          <button type="button" className="text-link min-h-11 font-semibold" onClick={onRetry}>
            Try again
          </button>
        </p>
      ) : items.length === 0 ? (
        <p className="text-muted-foreground text-sm italic">
          Run the randomizer and save a choice. It will appear here.
        </p>
      ) : (
        <DragDropProvider
          onDragStart={() => feedback('selection')}
          onDragEnd={event => {
            if (event.canceled || isSaving) return;
            const next = move(keys, event);
            if (next.some((key, index) => key !== keys[index])) onReorder?.(next);
          }}
        >
          <ul className="bg-card/50 border-border/60 rounded-2xl border px-2">
            {items.map((item, index) => (
              <NextUpRow
                key={nextUpKey(item)}
                item={item}
                outside={Boolean(spinKeys && !spinKeys.has(nextUpKey(item)))}
                index={index}
                keys={keys}
                editing={editing && canMove}
                isSaving={isSaving}
                onClear={onClear}
                onReorder={onReorder}
              />
            ))}
          </ul>
        </DragDropProvider>
      )}
    </section>
  );
}

function NextUpRow({
  item,
  outside,
  index,
  keys,
  editing,
  isSaving,
  onClear,
  onReorder,
}: Pick<Props, 'isSaving' | 'onClear' | 'onReorder'> & {
  item: RandomizerTarget;
  outside: boolean;
  index: number;
  keys: string[];
  editing: boolean;
}) {
  const label =
    item.targetType === 'coloring_page' && item.subtitle
      ? item.title + ', ' + item.subtitle
      : item.title;
  const { ref, handleRef, isDragging } = useSortable({
    id: nextUpKey(item),
    index,
    disabled: !onReorder || isSaving || keys.length < 2,
  });
  return (
    <li
      ref={onReorder && keys.length > 1 ? ref : undefined}
      className="border-border/60 data-[dragging=true]:bg-card @container flex items-center border-b last:border-b-0"
      data-dragging={isDragging}
    >
      {onReorder && keys.length > 1 && (
        <button
          type="button"
          ref={handleRef}
          disabled={isSaving}
          aria-label={'Move ' + label}
          className="text-muted-foreground flex size-11 shrink-0 cursor-grab touch-none items-center justify-center select-none [-webkit-touch-callout:none]"
        >
          <GripVertical aria-hidden className="size-5" />
        </button>
      )}
      <Link
        draggable={false}
        to={item.href}
        className="hover:bg-background/35 flex min-w-0 flex-1 items-center gap-2.5 rounded-lg py-3"
      >
        <span className="bg-muted relative flex size-[46px] shrink-0 items-center justify-center overflow-hidden rounded-lg @lg:size-18">
          <ImageIcon aria-hidden className="text-muted-foreground size-5" />
          {item.imageUrl && (
            <PrivateFileImage
              src={item.imageUrl}
              alt=""
              loading="lazy"
              draggable={false}
              className="absolute inset-0 size-full object-cover"
            />
          )}
        </span>
        <span className="min-w-0">
          <span className="line-clamp-2 text-[15px] leading-tight font-bold wrap-anywhere @lg:text-base">
            {item.title}
          </span>
          <span className="text-muted-foreground mt-1 line-clamp-2 text-[13px] leading-snug wrap-anywhere">
            {item.targetType === 'diamond_project'
              ? item.statusLabel
              : item.subtitle || RANDOMIZER_TARGET_TYPE_LABELS[item.targetType]}
          </span>
          {outside && (
            <span className="text-muted-foreground block text-[13px]">Outside this spin</span>
          )}
        </span>
      </Link>
      {editing ? (
        [-1, 1].map(delta => {
          const unavailable = isSaving || !keys[index + delta];
          const Icon = delta < 0 ? ArrowUp : ArrowDown;
          return (
            <button
              type="button"
              key={delta}
              aria-label={'Move ' + label + (delta < 0 ? ' up' : ' down')}
              aria-disabled={unavailable}
              className="text-link flex size-11 shrink-0 items-center justify-center aria-disabled:opacity-30"
              onClick={() => {
                if (unavailable) return;
                const next = [...keys];
                next.splice(index, 1);
                next.splice(index + delta, 0, keys[index]);
                onReorder?.(next);
              }}
            >
              <Icon aria-hidden className="size-5" />
            </button>
          );
        })
      ) : (
        <button
          type="button"
          disabled={isSaving}
          aria-label={'Unpin ' + label}
          onClick={() => onClear(item)}
          className="text-link flex size-11 shrink-0 items-center justify-center"
        >
          <PinOff aria-hidden className="size-5" />
        </button>
      )}
    </li>
  );
}
