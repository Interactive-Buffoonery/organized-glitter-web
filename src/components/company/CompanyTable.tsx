/**
 * @fileoverview Company Management Table Component
 *
 * Displays a comprehensive table of user companies with management capabilities
 * including viewing, editing, and deleting companies. Uses user-scoped service
 * queries to count projects and ensure data integrity.
 *
 * @author @serabi
 * @version 1.0.0
 * @since 2024-06-29
 */

import { useState, useEffect, useRef } from 'react';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Button } from '@/components/ui/button';
import { Trash2, ExternalLink, Loader2, FileText, MoreHorizontal, Pencil } from 'lucide-react';
import { CompaniesService } from '@/services/pocketbase/companies.service';
import { createLogger } from '@/utils/logger';
import { useAuth } from '@/hooks/useAuth';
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

const logger = createLogger('CompanyTable');

/**
 * Props interface for the CompanyTable component
 *
 * @interface CompanyTableProps
 * @property {CompanyListItem[]} companies - Array of company records from PocketBase
 * @property {boolean} loading - Whether the companies data is currently loading
 */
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
  const menuTrigger = useRef<HTMLButtonElement>(null);
  const selectedAction = useRef<typeof onEdit | null>(null);

  return (
    <>
      <div className="sm:hidden">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              ref={menuTrigger}
              type="button"
              variant="ghost"
              size="icon"
              aria-label={`Actions for ${name}`}
              className="text-primary size-11"
            >
              <MoreHorizontal aria-hidden="true" className="size-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent
            align="end"
            onCloseAutoFocus={event => {
              const action = selectedAction.current;
              selectedAction.current = null;
              if (!action || !menuTrigger.current) return;
              event.preventDefault();
              action(menuTrigger.current);
            }}
          >
            <DropdownMenuItem
              className="min-h-11 gap-2"
              onSelect={() => {
                selectedAction.current = onEdit;
              }}
            >
              <Pencil aria-hidden="true" className="size-4" />
              Edit
            </DropdownMenuItem>
            <DropdownMenuItem
              className="text-destructive-text focus:text-destructive-text min-h-11 gap-2"
              onSelect={() => {
                selectedAction.current = onDelete;
              }}
            >
              <Trash2 aria-hidden="true" className="size-4" />
              Delete
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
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
  const [projectCounts, setProjectCounts] = useState<Record<string, number>>({});
  const [loadingCounts, setLoadingCounts] = useState(true);
  const [countsError, setCountsError] = useState(false);
  const [countsRefreshKey, setCountsRefreshKey] = useState(0);
  const [dialog, setDialog] = useState<{
    action: 'edit' | 'delete';
    company: CompanyListItem;
    trigger: HTMLButtonElement;
  } | null>(null);
  const { user, isAuthenticated } = useAuth();
  const deleteCompanyMutation = useDeleteCompany();

  useEffect(() => {
    let isCurrent = true;

    /**
     * Fetches all company project counts in one authenticated request
     *
     * Efficiently retrieves the number of projects associated with each company
     * using server-side user scoping to ensure data security.
     *
     * Security Features:
     * - Uses the authenticated aggregate route
     * - Ensures users can only see their own data
     *
     * Performance Features:
     * - One request regardless of the number of companies
     * - Minimal data transfer (company IDs and counts only)
     *
     * @async
     * @function
     * @returns {Promise<void>} Resolves when all project counts are fetched
     *
     * @example
     * // Called automatically when companies array changes
     * // Updates projectCounts state with company ID -> count mapping
     */
    const fetchProjectCounts = async () => {
      if (!companies.length || !isAuthenticated || !user?.id) {
        setProjectCounts({});
        setCountsError(false);
        setLoadingCounts(false);
        return;
      }

      try {
        setLoadingCounts(true);
        setCountsError(false);

        const aggregateCounts = await CompaniesService.getProjectCounts();
        const counts = Object.fromEntries(
          companies.map(company => [company.id, aggregateCounts[company.id] ?? 0])
        );

        if (isCurrent) {
          setProjectCounts(counts);
        }
      } catch (error) {
        logger.error('Error fetching project counts:', error);
        if (isCurrent) {
          setCountsError(true);
        }
      } finally {
        if (isCurrent) {
          setLoadingCounts(false);
        }
      }
    };

    void fetchProjectCounts();

    return () => {
      isCurrent = false;
    };
  }, [companies, countsRefreshKey, isAuthenticated, user?.id]);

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
      {countsError ? (
        <div
          className="border-border bg-muted/30 mb-3 flex items-center justify-between gap-3 rounded-md border px-3 py-2"
          role="alert"
        >
          <span className="text-muted-foreground text-sm">Project counts are unavailable.</span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setCountsRefreshKey(current => current + 1)}
          >
            Retry project counts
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
            const count = loadingCounts ? (
              <Loader2 className="size-4 animate-spin" />
            ) : countsError ? (
              <span className="text-muted-foreground text-sm">Unavailable</span>
            ) : projectCounts[company.id] ? (
              <Link
                to={`/dashboard?company=${encodeURIComponent(company.id)}`}
                className="text-link inline-flex items-center hover:underline"
              >
                <FileText aria-hidden="true" className="mr-1 size-4 max-sm:hidden" />
                {projectCounts[company.id]}{' '}
                {projectCounts[company.id] === 1 ? 'project' : 'projects'}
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
