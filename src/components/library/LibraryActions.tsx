import { lazy, Suspense, useRef, useState, type ReactNode } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useMutation } from '@tanstack/react-query';
import { useCompactLibrary } from '@/components/shared/useCompactLibrary';
import type { ProjectStatus } from '@/types/project';
import { LibraryContext } from './libraryContext';
import { useUpdateProjectStatus } from '@/hooks/mutations/useUpdateProjectStatus';
import { useUpdateColoringBook } from '@/hooks/mutations/coloring/useUpdateColoringBook';
import { useCompletionStatusConfirmation } from '@/hooks/useCompletionStatusConfirmation';
import { captureSessionIdentity, isCurrentSessionIdentity } from '@/services/auth/sessionIdentity';
import { notify, notifyStatusChanged } from '@/lib/notifications';
import { getColoringBookDetailPath } from '@/pages/coloringBookNavigation';
import { COLORING_BOOK_STATUS_LABEL, PROJECT_FILTER_STATUS_LABEL } from '@/utils/statusColors';
import type { ColoringBooksStatusOptions } from '@/types/pocketbase.types';
import { feedback } from '@/preview/mobile';
import { collectionsEnabled } from '@/features/collections/flags';
import { QuickLog } from '@/preview/QuickLog';
import { lazyPanel } from '@/utils/perf/lazyPanel';
import { transitions, type LibraryItem, type Shortcut } from './shortcuts';
const ItemCollectionEditor = lazy(() => import('@/features/collections/ItemCollectionEditor'));
const BookCollectionEditor = lazy(() =>
  import('@/features/collections/ItemCollectionEditor').then(module => ({
    default: module.BookCollectionEditor,
  }))
);
const ProjectEditDrawer = lazyPanel(
  'ProjectEditDrawer',
  () => import('@/components/projects/ProjectEditDrawer')
);
const ColoringBookEditDrawer = lazyPanel(
  'ColoringBookEditDrawer',
  () => import('@/components/coloring/ColoringBookEditDrawer')
);
const editorFor = (kind: LibraryItem['kind']) =>
  kind === 'kit' ? ProjectEditDrawer : ColoringBookEditDrawer;
const preloadEditor = (kind: LibraryItem['kind']) => editorFor(kind).preload();

type Selection = { item: LibraryItem; action: Shortcut };
export function LibraryActions({ userId, children }: { userId: string; children: ReactNode }) {
  const compact = useCompactLibrary();
  const [reveal, setReveal] = useState<string | null>(null);
  const [selection, setSelection] = useState<Selection | null>(null);
  const source = useRef<HTMLElement | null>(null);
  const navigate = useNavigate();
  const location = useLocation();
  const project = useUpdateProjectStatus();
  const book = useUpdateColoringBook('coloring_book_status_update');
  const kitConfirmation = useCompletionStatusConfirmation<HTMLElement>();
  const bookConfirmation = useCompletionStatusConfirmation<HTMLElement>({
    subject: 'book',
    countsAsFinished: false,
  });
  const restore = () => source.current?.focus({ preventScroll: true });
  const close = () => {
    setSelection(null);
    restore();
  };
  const closeCollection = () => {
    setSelection(null);
    requestAnimationFrame(restore);
  };
  const status = useMutation({
    retry: false,
    mutationFn: async (save: () => Promise<{ label: string; undo?: () => Promise<unknown> }>) =>
      save(),
    onSuccess: ({ label, undo }) => {
      feedback('success');
      if (!undo) return notifyStatusChanged(label);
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
    next: ColoringBooksStatusOptions,
    trigger: HTMLElement
  ) {
    source.current = trigger;
    close();
    const verify = guard();
    bookConfirmation.triggerRef.current = trigger;
    void bookConfirmation.requestChange(data.status, next, data.dateCompleted, () =>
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
    if (
      action === 'Collection' &&
      (!collectionsEnabled() || captureSessionIdentity().accountId !== userId)
    )
      return;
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
      changeKit(item.data, transitions[action as keyof typeof transitions], trigger);
      return;
    }
    if (action === 'Edit') editorFor(item.kind).open(() => setSelection({ item, action }));
    else setSelection({ item, action });
  }
  function changeKit(
    data: Extract<LibraryItem, { kind: 'kit' }>['data'],
    next: ProjectStatus,
    trigger: HTMLElement
  ) {
    source.current = trigger;
    close();

    const verify = guard();
    kitConfirmation.triggerRef.current = trigger;
    void kitConfirmation.requestChange(data.status, next, data.dateCompleted, () =>
      status.mutate(async () => {
        verify();
        const updated = await project.mutateAsync({
          projectId: data.id,
          currentStatus: data.status,
          nextStatus: next,
          expectedRevision: data.revision ?? 0,
        });
        const label = PROJECT_FILTER_STATUS_LABEL[next];
        if (updated.recovered) return { label };
        return {
          label,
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
      })
    );
  }
  const item = selection?.item;
  const action = selection?.action;
  const onOpenChange = (open: boolean) => {
    if (!open) close();
  };
  return (
    <LibraryContext.Provider
      value={{
        userId,
        changeKit,
        changeBook,
        reveal,
        setReveal,
        compact: !!compact,
        busy: status.isPending,
        select,
        preloadEditor,
      }}
    >
      {children}
      {kitConfirmation.dialog}
      {bookConfirmation.dialog}
      {item && action === 'Edit' && (
        <Suspense fallback={<div role="status">Opening editor…</div>}>
          {item.kind === 'kit' ? (
            <ProjectEditDrawer projectId={item.data.id} isOpen onOpenChange={onOpenChange} />
          ) : (
            <ColoringBookEditDrawer bookId={item.data.id} isOpen onOpenChange={onOpenChange} />
          )}
        </Suspense>
      )}
      {item && action === 'Collection' && (
        <Suspense fallback={<div role="status">Loading collections…</div>}>
          {item.kind === 'kit' ? (
            <ItemCollectionEditor
              user={userId}
              item={{ kind: 'project', id: item.data.id, title: item.data.title }}
              onClose={closeCollection}
            />
          ) : (
            <BookCollectionEditor
              user={userId}
              book={{ id: item.data.id, title: item.data.title }}
              onClose={closeCollection}
            />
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
