import type { ReactNode } from 'react';
import { ChevronRight } from 'lucide-react';
import { feedback } from './mobile';

const order = [
  'progress',
  'in_progress',
  'kitted',
  'onhold',
  'stash',
  'in_stash',
  'purchased',
  'wishlist',
  'completed',
  'archived',
  'destashed',
];

export function Shelves<T extends { id: string; status: string }>({
  items,
  grouped,
  list,
  label,
  select,
  render,
}: {
  items: T[];
  grouped: boolean;
  list: boolean;
  label: (status: T['status']) => string;
  select: (status: T['status']) => void;
  render: (item: T) => ReactNode;
}) {
  const groups = new Map<T['status'], T[]>();
  for (const item of items) {
    const key = grouped ? item.status : items[0].status;
    const group = groups.get(key);
    if (group) group.push(item);
    else groups.set(key, [item]);
  }
  return (
    <div className="preview-shelves">
      {[...groups]
        .sort(([a], [b]) => order.indexOf(a) - order.indexOf(b))
        .map(([key, rows]) => (
          <section key={key}>
            {grouped && (
              <h2>
                <button
                  type="button"
                  className="preview-shelf"
                  onClick={() => {
                    feedback('selection');
                    select(key);
                    window.scrollTo({ top: 0, behavior: 'instant' });
                  }}
                >
                  {label(key)} <span>{rows.length}</span>
                  <ChevronRight size={18} aria-hidden />
                </button>
              </h2>
            )}
            <div className={list ? 'preview-rows' : 'preview-covers'}>
              {rows.map(item => (
                <div key={item.id}>{render(item)}</div>
              ))}
            </div>
          </section>
        ))}
    </div>
  );
}
