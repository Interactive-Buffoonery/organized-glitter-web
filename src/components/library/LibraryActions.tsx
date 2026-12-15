import { createContext, lazy, Suspense, useRef, useState, type ReactNode } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useMutation } from '@tanstack/react-query';
import { Pin, PinOff, Check } from 'lucide-react';
import { Drawer, DrawerContent, DrawerTitle } from '@/components/ui/drawer';
import { Button } from '@/components/ui/button';
import { useCompactLibrary } from '@/components/shared/CompactLibrary';
import { useHomePins } from '@/features/overview/useHomeActions';
import type { SwipeSide } from '@/features/overview/homeSwipe';
import { useUpdateProjectStatus } from '@/hooks/mutations/useUpdateProjectStatus';
import { useUpdateColoringBook } from '@/hooks/mutations/coloring/useUpdateColoringBook';
import { useCompletionStatusConfirmation } from '@/hooks/useCompletionStatusConfirmation';
import { captureSessionIdentity, isCurrentSessionIdentity } from '@/services/auth/sessionIdentity';
import { notify, notifyStatusChanged } from '@/lib/notifications';
import { getColoringBookDetailPath } from '@/pages/coloringBookNavigation';
import { COLORING_BOOK_STATUS_LABEL, PROJECT_FILTER_STATUS_LABEL } from '@/utils/statusColors';
import { ColoringBooksStatusOptions } from '@/types/pocketbase.types';
import { feedback } from '@/preview/mobile';
import { QuickLog } from '@/preview/QuickLog';
import { panels, transitions, type LibraryItem, type Shortcut } from './shortcuts';
const ProjectEditDrawer = lazy(() => import('@/components/projects/ProjectEditDrawer'));
const ColoringBookEditDrawer = lazy(() => import('@/components/coloring/ColoringBookEditDrawer'));

type Reveal = { key: string; side: SwipeSide };
type Selection = { item: LibraryItem; action: Shortcut };
export const LibraryContext = createContext<{
  reveal: Reveal | null;
  setReveal: React.Dispatch<React.SetStateAction<Reveal | null>>;
  select: (item: LibraryItem, action: Shortcut, source: HTMLElement) => void;
  busy: boolean;
  grid: boolean;
} | null>(null);

export function LibraryActions({ userId, children }: { userId: string; children: ReactNode }) {
  const compact = useCompactLibrary();
  return compact ? (
    <Actions key={userId} userId={userId} grid={compact.layout === 'grid'}>
      {children}
    </Actions>
  ) : (
    children
  );
}

function Actions({
  children,
  userId,
  grid,
}: {
  children: ReactNode;
  userId: string;
  grid: boolean;
}) {
  const [reveal, setReveal] = useState<Reveal | null>(null);
  const [selection, setSelection] = useState<Selection | null>(null);
  const source = useRef<HTMLElement | null>(null);
  const navigate = useNavigate();
  const location = useLocation();
  const project = useUpdateProjectStatus();
  const book = useUpdateColoringBook('coloring_book_status_update');
  const { requestChange, dialog } = useCompletionStatusConfirmation({
    subject: 'book',
    countsAsFinished: false,
  });
  const restore = () => source.current?.focus({ preventScroll: true });
  const close = () => {
    setSelection(null);
    restore();
  };
  const status = useMutation({
    retry: false,
    mutationFn: async (save: () => Promise<{ label: string; undo: () => Promise<unknown> }>) =>
      save(),
    onSuccess: ({ label, undo }) => {
      feedback('success');
      notifyStatusChanged(label, () => {
        void undo().catch(() =>
          notify({
            kind: 'error',
            title: 'Could not undo the change',
            description: 'Check the current status in your Library.',
          })
        );
      });
    },
    onError: () =>
      notify({
        kind: 'error',
        title: 'Could not change status',
        description: 'Refresh your Library and try again.',
      }),
  });
  function guard() {
    const session = captureSessionIdentity();
    return () => {
      if (session.accountId !== userId || !isCurrentSessionIdentity(session))
        throw Error('Account changed');
    };
  }
  function changeBook(
    data: Extract<LibraryItem, { kind: 'book' }>['data'],
    next: ColoringBooksStatusOptions
  ) {
    close();
    const verify = guard();
    void requestChange(data.status, next, data.dateCompleted, () =>
      status.mutate(async () => {
        verify();
        const { book: updated } = await book.mutateAsync({
          bookId: data.id,
          patch: { status: next },
          expectedRevision: data.revision ?? 0,
        });
        return {
          label: COLORING_BOOK_STATUS_LABEL[next],
          undo: async () => {
            verify();
            await book.mutateAsync({
              bookId: data.id,
              patch: {
                status: data.status,
                ...(updated.dateCompleted !== data.dateCompleted && {
                  date_completed: data.dateCompleted,
                }),
              },
              expectedRevision: updated.revision ?? 0,
            });
          },
        };
      })
    );
  }
  function select(item: LibraryItem, action: Shortcut, trigger: HTMLElement) {
    source.current = trigger;
    setReveal(null);
    if (action === 'Pages') {
      const returnTo = location.pathname + location.search;
      void navigate(getColoringBookDetailPath(item.data.id, returnTo) + '#pages', {
        state: { fromLibrary: true, returnTo },
      });
      return;
    }
    if (action in transitions && item.kind === 'kit') {
      close();
      const data = item.data;
      const next = transitions[action as keyof typeof transitions];
      const verify = guard();
      status.mutate(async () => {
        verify();
        const updated = await project.mutateAsync({
          projectId: data.id,
          currentStatus: data.status,
          nextStatus: next,
          expectedRevision: data.revision ?? 0,
        });
        return {
          label: PROJECT_FILTER_STATUS_LABEL[next],
          undo: async () => {
            verify();
            await project.mutateAsync({
              projectId: data.id,
              currentStatus: next,
              nextStatus: data.status,
              expectedRevision: updated.revision ?? 0,
            });
          },
        };
      });
      return;
    }
    setSelection({ item, action });
  }
  const item = selection?.item;
  const action = selection?.action;
  const onOpenChange = (open: boolean) => {
    if (!open) close();
  };
  return (
    <LibraryContext.Provider value={{ reveal, setReveal, grid, busy: status.isPending, select }}>
      {children}
      {dialog}
      {item && (action === 'More' || action === 'Status') && (
        <Drawer open onOpenChange={onOpenChange}>
          <DrawerContent
            aria-describedby={undefined}
            onCloseAutoFocus={e => {
              e.preventDefault();
              restore();
            }}
            className="mx-auto max-h-[85dvh] max-w-lg px-4 pb-[max(1rem,env(safe-area-inset-bottom))]"
          >
            <DrawerTitle className="line-clamp-2 py-4 text-center">{item.data.title}</DrawerTitle>
            <div className="flex flex-col overflow-y-auto">
              {action === 'Status' && item.kind === 'book' ? (
                Object.values(ColoringBooksStatusOptions).map(value => (
                  <Button
                    type="button"
                    key={value}
                    variant="ghost"
                    className="justify-start"
                    disabled={value === item.data.status}
                    onClick={() => changeBook(item.data, value)}
                  >
                    {COLORING_BOOK_STATUS_LABEL[value]}
                    {value === item.data.status && <Check aria-hidden />}
                  </Button>
                ))
              ) : (
                <>
                  {[...new Set<Shortcut>([...panels(item).log, ...panels(item).manage, 'Edit'])]
                    .filter(a => a !== 'More')
                    .map(a => (
                      <Button
                        type="button"
                        variant="ghost"
                        className="justify-start"
                        key={a}
                        onClick={() => {
                          if (source.current) select(item, a, source.current);
                        }}
                      >
                        {a === 'Log'
                          ? 'Log progress'
                          : a === 'Photo'
                            ? 'Add photo'
                            : a === 'Status'
                              ? 'Change status'
                              : a}
                      </Button>
                    ))}
                  {item.kind === 'kit' && item.data.status === 'progress' && (
                    <PinAction userId={userId} id={item.data.id} close={close} />
                  )}
                </>
              )}
            </div>
            <Button type="button" variant="outline" className="mt-2" onClick={close}>
              Cancel
            </Button>
          </DrawerContent>
        </Drawer>
      )}
      {item && action === 'Edit' && (
        <Suspense fallback={<div role="status">Opening editor…</div>}>
          {item.kind === 'kit' ? (
            <ProjectEditDrawer projectId={item.data.id} isOpen onOpenChange={onOpenChange} />
          ) : (
            <ColoringBookEditDrawer bookId={item.data.id} isOpen onOpenChange={onOpenChange} />
          )}
        </Suspense>
      )}
      {item?.kind === 'kit' && (action === 'Log' || action === 'Photo') && (
        <QuickLog
          item={{
            kind: 'diamond-project',
            id: item.data.id,
            title: item.data.title,
            thumbnailUrl: item.data.imageUrl,
          }}
          openPhoto={action === 'Photo'}
          close={close}
          restore={restore}
        />
      )}
    </LibraryContext.Provider>
  );
}

function PinAction({ userId, id, close }: { userId: string; id: string; close: () => void }) {
  const pins = useHomePins(userId);
  const key = 'diamond-project-' + id;
  const pinned = pins.keys.includes(key);
  const Icon = pinned ? PinOff : Pin;
  if (pins.failed)
    return (
      <Button type="button" variant="ghost" onClick={() => void pins.retry()}>
        Retry loading pins
      </Button>
    );
  return (
    <Button
      type="button"
      className="justify-start"
      variant="ghost"
      disabled={!pins.canSave}
      onClick={() => {
        pins.toggle(key);
        close();
      }}
    >
      <Icon aria-hidden />
      {pinned ? 'Unpin from Home' : 'Pin to Home'}
    </Button>
  );
}
