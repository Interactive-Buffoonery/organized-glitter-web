import { useRef, useState } from 'react';
import { Edit2, Loader2, Plus, Trash2 } from 'lucide-react';
import { CompactRowActions } from '@/components/manage-lists/CompactRowActions';
import { restoreRowActionFocus } from '@/components/manage-lists/restoreRowActionFocus';
import { ManageListHeader, ManageListsLayout } from '@/components/manage-lists/ManageListsLayout';
import { Button } from '@/components/ui/button';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { buttonVariants } from '@/components/ui/variants';
import { notify } from '@/lib/notifications';
import { useAuth } from '@/hooks/useAuth';
import { useAppReady } from '@/hooks/useAppReady';
import { useColoringMediums } from '@/hooks/queries/coloring/useColoringMediums';
import {
  useCreateColoringMedium,
  useDeleteColoringMedium,
  useUpdateColoringMedium,
} from '@/hooks/mutations/coloring/useColoringMediumMutations';
import { MediumAddForm } from '@/components/coloring/mediums/MediumAddForm';
import { MEDIUM_TYPE_LABELS } from '@/components/coloring/mediums/mediumCopy';
import type { ColoringMediumFormValues, ColoringMediumRecord } from '@/types/coloringMedium';

export default function ColoringMediumList() {
  useAppReady();
  const { user } = useAuth();
  const mediumsQuery = useColoringMediums(user?.id);
  const createMedium = useCreateColoringMedium();
  const updateMedium = useUpdateColoringMedium();
  const deleteMedium = useDeleteColoringMedium();
  const [editing, setEditing] = useState<
    { id?: string; values?: ColoringMediumFormValues } | undefined
  >();
  const [mediumToDelete, setMediumToDelete] = useState<ColoringMediumRecord | null>(null);
  const [isSavingLocally, setIsSavingLocally] = useState(false);
  const editTrigger = useRef<HTMLButtonElement>(null);
  const deleteTrigger = useRef<HTMLButtonElement>(null);
  const isSavingRef = useRef(false);
  const editSessionRef = useRef(0);

  const isSaving = isSavingLocally || createMedium.isPending || updateMedium.isPending;
  const isEditorLocked = isSaving || mediumsQuery.isFetching;

  const openEdit = (medium: ColoringMediumRecord, trigger: HTMLButtonElement) => {
    if (isEditorLocked || isSavingRef.current) return;
    editTrigger.current = trigger;
    editSessionRef.current += 1;
    setEditing({
      id: medium.id,
      values: {
        name: medium.name,
        type: medium.type,
        brand: medium.brand,
        colorCount: medium.colorCount ? String(medium.colorCount) : '',
        notes: medium.notes,
      },
    });
  };

  const openCreate = (event: React.MouseEvent<HTMLButtonElement>) => {
    if (isEditorLocked || isSavingRef.current) return;
    editTrigger.current = event.currentTarget;
    editSessionRef.current += 1;
    setEditing({});
  };

  const closeEditor = () => {
    editSessionRef.current += 1;
    setEditing(undefined);
  };

  const handleSubmit = async (values: ColoringMediumFormValues) => {
    if (!editing || isSaving) return;
    if (isSavingRef.current) return;
    isSavingRef.current = true;
    setIsSavingLocally(true);
    const editSession = editSessionRef.current;

    try {
      if (editing.id) {
        await updateMedium.mutateAsync({ id: editing.id, input: values });
      } else {
        await createMedium.mutateAsync(values);
      }
      if (editSession === editSessionRef.current) {
        closeEditor();
      }
    } catch (error) {
      if (editSession === editSessionRef.current) {
        notify({
          kind: 'error',
          title: 'Could not save coloring medium',
          description: error instanceof Error ? error.message : 'Please try again.',
        });
      }
    } finally {
      isSavingRef.current = false;
      setIsSavingLocally(false);
    }
  };

  const openDelete = (medium: ColoringMediumRecord, trigger: HTMLButtonElement) => {
    deleteTrigger.current = trigger;
    setMediumToDelete(medium);
  };

  const handleConfirmDelete = () => {
    if (!mediumToDelete) return;

    deleteMedium.mutate(mediumToDelete.id, {
      onSettled: () => {
        setMediumToDelete(null);
      },
    });
  };

  return (
    <ManageListsLayout>
      <ManageListHeader
        title="Coloring mediums"
        action={
          <Button type="button" variant="glass" onClick={openCreate} disabled={isEditorLocked}>
            <Plus className="mr-2 size-4" />
            Add coloring medium
          </Button>
        }
      />

      {mediumsQuery.isLoading ? (
        <div className="flex items-center justify-center py-8">
          <Loader2 className="text-primary size-8 animate-spin" />
        </div>
      ) : mediumsQuery.isError && !mediumsQuery.data ? (
        <p role="alert">
          Couldn’t load this list.{' '}
          <Button type="button" onClick={() => void mediumsQuery.refetch()}>
            Try again
          </Button>
        </p>
      ) : mediumsQuery.data?.items.length ? (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Name</TableHead>
              <TableHead className="hidden sm:table-cell">Type</TableHead>
              <TableHead className="hidden sm:table-cell">Brand</TableHead>
              <TableHead className="hidden sm:table-cell">Colors</TableHead>
              <TableHead className="w-16 text-right sm:w-32">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {mediumsQuery.data.items.map(medium => (
              <TableRow key={medium.id}>
                <TableCell className="font-medium max-sm:wrap-anywhere max-sm:whitespace-normal">
                  {medium.name}
                  <div className="text-muted-foreground mt-1 text-sm font-normal sm:hidden">
                    {MEDIUM_TYPE_LABELS[medium.type]}
                    {medium.brand && `, ${medium.brand}`}
                    {medium.colorCount ? `, ${medium.colorCount} colors` : null}
                  </div>
                </TableCell>
                <TableCell className="hidden sm:table-cell">
                  {MEDIUM_TYPE_LABELS[medium.type]}
                </TableCell>
                <TableCell className="hidden sm:table-cell">{medium.brand || 'No brand'}</TableCell>
                <TableCell className="hidden sm:table-cell">
                  {medium.colorCount || 'Not recorded'}
                </TableCell>
                <TableCell>
                  <CompactRowActions
                    name={medium.name}
                    onEdit={trigger => openEdit(medium, trigger)}
                    onDelete={trigger => openDelete(medium, trigger)}
                    editDisabled={isEditorLocked}
                    deleteDisabled={deleteMedium.isPending}
                  />
                  <div className="hidden justify-end gap-2 sm:flex">
                    <Button
                      type="button"
                      variant="outline"
                      size="icon-sm"
                      onClick={event => openEdit(medium, event.currentTarget)}
                      disabled={isEditorLocked}
                      aria-label={`Edit ${medium.name}`}
                    >
                      <Edit2 className="size-4" />
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="icon-sm"
                      onClick={event => openDelete(medium, event.currentTarget)}
                      disabled={deleteMedium.isPending}
                      aria-label={`Delete ${medium.name}`}
                    >
                      <Trash2 className="size-4" />
                    </Button>
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      ) : (
        <p className="text-muted-foreground py-8 text-center">
          You haven't added any coloring mediums yet.
        </p>
      )}

      <AlertDialog
        open={Boolean(mediumToDelete)}
        onOpenChange={open => {
          if (!open) setMediumToDelete(null);
        }}
      >
        <AlertDialogContent
          onCloseAutoFocus={event => restoreRowActionFocus(event, deleteTrigger.current)}
        >
          <AlertDialogHeader>
            <AlertDialogTitle className="max-sm:wrap-anywhere">
              Delete {mediumToDelete?.name}?
            </AlertDialogTitle>
            <AlertDialogDescription>
              This permanently deletes the coloring medium. A medium that is still used by a
              coloring page cannot be deleted; remove it from those pages first.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className={buttonVariants({ variant: 'destructive' })}
              disabled={deleteMedium.isPending}
              onClick={handleConfirmDelete}
            >
              {deleteMedium.isPending && <Loader2 className="mr-2 size-4 animate-spin" />}
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Dialog open={Boolean(editing)} onOpenChange={open => !open && closeEditor()}>
        <DialogContent
          onCloseAutoFocus={event => restoreRowActionFocus(event, editTrigger.current)}
        >
          <DialogHeader>
            <DialogTitle>
              {editing?.id ? 'Edit coloring medium' : 'Add coloring medium'}
            </DialogTitle>
          </DialogHeader>
          {editing && (
            <MediumAddForm
              key={editSessionRef.current}
              fields="full"
              initialValues={editing.values}
              submitLabel="Save"
              isSaving={isSaving}
              onSubmit={values => void handleSubmit(values)}
              onCancel={closeEditor}
            />
          )}
        </DialogContent>
      </Dialog>
    </ManageListsLayout>
  );
}
