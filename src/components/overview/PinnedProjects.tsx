import { move } from '@dnd-kit/helpers';
import { DragDropProvider } from '@dnd-kit/react';
import { useSortable } from '@dnd-kit/react/sortable';
import { GripVertical, Pin } from 'lucide-react';
import { useRef, useState } from 'react';
import { SectionHeading } from '@/components/shared/Section';
import { useRowActions } from '@/features/overview/useHomeActions';
import { feedback } from '@/preview/mobile';
import type { OverviewFeedItem } from '@/services/pocketbase/overview.service';
import { OverviewActivityRow } from './OverviewActivityRow';

export function PinnedProjects({ items }: { items: OverviewFeedItem[] }) {
  const { reorder, canSave, setReveal } = useRowActions();
  const [editing, setEditing] = useState(false);
  const keys = items.map(item => item.key);
  const lastTarget = useRef<string | number | undefined>(undefined);
  const canMove = items.length > 1;
  return (
    <section aria-labelledby="home-pinned" className="mb-5">
      <div className="flex min-h-11 items-center justify-between">
        <SectionHeading id="home-pinned" className="m-0 flex items-center gap-2">
          <Pin aria-hidden className="size-4 rotate-12" />
          Pinned
        </SectionHeading>
        {canMove && (
          <button
            type="button"
            className="text-link min-h-11 px-2 text-sm font-semibold"
            onClick={() => {
              setReveal(null);
              setEditing(!editing);
            }}
          >
            {editing ? 'Done' : 'Reorder'}
          </button>
        )}
      </div>
      <DragDropProvider
        onDragStart={() => {
          lastTarget.current = undefined;
          setReveal(null);
          feedback('selection');
        }}
        onDragOver={({ operation }) => {
          const id = operation.target?.id;
          if (id !== undefined && id !== lastTarget.current) feedback('selection');
          lastTarget.current = id;
        }}
        onDragEnd={event => {
          if (event.canceled) return;
          const next = move(keys, event);
          if (next.some((key, index) => key !== keys[index])) reorder(next);
        }}
      >
        <ul className="bg-card/50 border-border/60 rounded-2xl border px-2">
          {items.map((item, index) =>
            canMove ? (
              <PinnedRow
                key={item.key}
                item={item}
                index={index}
                enabled={canSave}
                editing={editing}
                keysInView={keys}
              />
            ) : (
              <OverviewActivityRow key={item.key} item={item} />
            )
          )}
        </ul>
      </DragDropProvider>
    </section>
  );
}

function PinnedRow({
  item,
  index,
  enabled,
  editing,
  keysInView,
}: {
  item: OverviewFeedItem;
  index: number;
  enabled: boolean;
  editing: boolean;
  keysInView: string[];
}) {
  const { ref, handleRef, isDragging } = useSortable({
    id: item.key,
    index,
    disabled: !enabled,
  });
  return (
    <OverviewActivityRow
      item={item}
      rowRef={ref}
      dragging={isDragging}
      order={editing ? keysInView : undefined}
      grip={
        <button
          type="button"
          ref={handleRef}
          disabled={!enabled}
          aria-label={'Move ' + item.title}
          className="text-muted-foreground flex min-h-11 w-11 shrink-0 cursor-grab touch-none items-center justify-center select-none [-webkit-touch-callout:none]"
        >
          <GripVertical aria-hidden className="size-5" />
        </button>
      }
    />
  );
}
