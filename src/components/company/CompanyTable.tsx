import { useState } from 'react';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { CompactRowActions } from '@/components/manage-lists/CompactRowActions';
import { Button } from '@/components/ui/button';
import { Trash2, ExternalLink, Loader2, FileText, Pencil } from 'lucide-react';
import { useCompanyProjectCounts } from '@/hooks/queries/useCompanyProjectCounts';
import EditCompanyDialog from './EditCompanyDialog';
import { Link } from 'react-router-dom';
import type { CompanyListItem } from '@/services/pocketbase/companies.service';
import { getSafeHref } from '@/utils/ui/urlSanitizer';
import { useDeleteCompany } from '@/hooks/mutations/useCompanyMutations';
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

interface CompanyTableProps {
  companies: CompanyListItem[];
  loading: boolean;
}

function CompanyActions({
  name,
  onEdit,
  onDelete,
}: {
  name: string;
  onEdit: (trigger: HTMLButtonElement) => void;
  onDelete: (trigger: HTMLButtonElement) => void;
}) {
  return (
    <>
      <CompactRowActions name={name} onEdit={onEdit} onDelete={onDelete} />
      <div className="hidden gap-x-1 sm:flex">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={event => onEdit(event.currentTarget)}
          className="text-primary hover:bg-primary/10 hover:text-primary"
        >
          <Pencil aria-hidden="true" className="size-4" />
          <span className="sr-only">Edit</span>
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={event => onDelete(event.currentTarget)}
          className="text-destructive-text hover:bg-destructive/10 hover:text-destructive-text"
        >
          <Trash2 aria-hidden="true" className="size-4" />
          <span className="sr-only">Delete</span>
        </Button>
      </div>
    </>
  );
}

const CompanyTable = ({ companies, loading }: CompanyTableProps) => {
  const projectCounts = useCompanyProjectCounts(companies.length > 0);
  const [dialog, setDialog] = useState<{
    action: 'edit' | 'delete';
    company: CompanyListItem;
    trigger: HTMLButtonElement;
  } | null>(null);
  const deleteCompanyMutation = useDeleteCompany();

  const closeDialog = () => setDialog(current => (current === dialog ? null : current));

  const restoreDialogFocus = (event: Event) => {
    if (!dialog?.trigger.isConnected) return;
    event.preventDefault();
    dialog.trigger.focus({ preventScroll: true });
  };

  const confirmDeleteCompany = () => {
    if (!dialog) return;
    deleteCompanyMutation.mutate({ id: dialog.company.id }, { onSettled: closeDialog });
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center p-8">
        <Loader2 className="text-primary size-8 animate-spin" />
      </div>
    );
  }

  if (companies.length === 0) {
    return (
      <div className="py-8 text-center">
        <p className="text-muted-foreground">You haven't added any companies yet.</p>
      </div>
    );
  }

  return (
    <>
      {projectCounts.isError ? (
        <div className="border-border bg-muted/30 mb-3 flex flex-wrap items-center justify-between gap-3 rounded-md border px-3 py-2">
          <span className="text-muted-foreground text-sm" role="alert">
            {projectCounts.data
              ? 'Showing the last known project counts.'
              : 'Project counts are unavailable.'}
          </span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            aria-disabled={projectCounts.isFetching}
            onClick={() => projectCounts.refetch({ cancelRefetch: false })}
          >
            {projectCounts.isFetching ? 'Retrying…' : 'Retry project counts'}
          </Button>
        </div>
      ) : null}
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Company Name</TableHead>
            <TableHead className="hidden sm:table-cell">Website</TableHead>
            <TableHead className="hidden sm:table-cell">Projects</TableHead>
            <TableHead className="w-16 sm:w-24">Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {companies.map(company => {
            const total = projectCounts.data?.[company.id] ?? 0;
            const count = projectCounts.isLoading ? (
              <Loader2 className="size-4 animate-spin" />
            ) : projectCounts.isError && !projectCounts.data ? (
              <span className="text-muted-foreground text-sm">Unavailable</span>
            ) : total ? (
              <Link
                to={`/dashboard?company=${encodeURIComponent(company.id)}`}
                className="text-link inline-flex items-center hover:underline"
              >
                <FileText aria-hidden="true" className="mr-1 size-4 max-sm:hidden" />
                {total} {total === 1 ? 'project' : 'projects'}
              </Link>
            ) : (
              <span className="text-muted-foreground text-sm">No projects</span>
            );

            return (
              <TableRow key={company.id}>
                <TableCell className="font-medium wrap-anywhere whitespace-normal">
                  {company.name}
                  <div className="mt-1 font-normal sm:hidden">{count}</div>
                </TableCell>
                <TableCell className="hidden sm:table-cell">
                  {getSafeHref(company.website_url) ? (
                    <a
                      href={getSafeHref(company.website_url)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-link flex items-center hover:underline"
                    >
                      <ExternalLink aria-hidden="true" className="mr-1 size-4 shrink-0" />
                      {company.website_url}
                    </a>
                  ) : (
                    <span className="text-muted-foreground text-sm">No website provided</span>
                  )}
                </TableCell>
                <TableCell className="hidden sm:table-cell">{count}</TableCell>
                <TableCell>
                  <CompanyActions
                    name={company.name}
                    onEdit={trigger => setDialog({ action: 'edit', company, trigger })}
                    onDelete={trigger => setDialog({ action: 'delete', company, trigger })}
                  />
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
      {dialog?.action === 'edit' && (
        <EditCompanyDialog
          key={dialog.company.id}
          company={dialog.company}
          onClose={closeDialog}
          onCloseAutoFocus={restoreDialogFocus}
        />
      )}
      {dialog?.action === 'delete' && (
        <AlertDialog
          open
          onOpenChange={open => {
            if (!open && !deleteCompanyMutation.isPending) closeDialog();
          }}
        >
          <AlertDialogContent onCloseAutoFocus={restoreDialogFocus}>
            <AlertDialogHeader>
              <AlertDialogTitle>Are you sure?</AlertDialogTitle>
              <AlertDialogDescription>
                This permanently deletes "{dialog.company.name}". A company that is still used by a
                project cannot be deleted; remove it from those projects first.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel disabled={deleteCompanyMutation.isPending}>
                Cancel
              </AlertDialogCancel>
              <AlertDialogAction
                onClick={event => {
                  event.preventDefault();
                  confirmDeleteCompany();
                }}
                disabled={deleteCompanyMutation.isPending}
              >
                {deleteCompanyMutation.isPending && (
                  <Loader2 className="mr-2 size-4 animate-spin" />
                )}
                Delete
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      )}
    </>
  );
};

export default CompanyTable;
