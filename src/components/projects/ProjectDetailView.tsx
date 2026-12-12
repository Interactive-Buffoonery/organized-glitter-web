/**
 * @fileoverview Project detail view component
 *
 * Editorial / airy layout: sticky meta sidebar on the right (desktop) or a
 * quiet inset list above the timeline (mobile). Whitespace separates regions
 * instead of stacked cards. iOS / macOS reading rhythm: hairline dividers
 * between rows, hover-revealed pencils.
 *
 * @author serabi
 * @since 2025-07-02
 */

import { sessionDraftKeys } from '@/services/auth/sessionDraftKeys';
import { useState, useCallback, useRef, type RefObject } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ChevronLeft, MoreHorizontal } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ProjectType, ProjectStatus, ProgressNote } from '@/types/project';
import { useProjectKitRelations } from '@/hooks/mutations/useProjectKitRelations';
import { ProjectCoverViewer } from '@/components/projects/ProjectCoverViewer';
import ProjectCoverImageEditor from '@/components/projects/ProjectCoverImageEditor';
import { ProjectByline } from './ProjectDetailFacts';
import { ProjectStatusSummary, ProjectKitAbout, ProjectKitTags } from './ProjectKitSummary';
import { SectionHeading } from '@/components/shared/Section';
import ProjectNotes from '@/components/projects/form/ProjectNotes';
import ProjectProgressNotes from '@/components/projects/ProjectProgressNotes';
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
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { PocketBaseUser } from '@/contexts/AuthContext';
import { cn } from '@/lib/utils';

interface ProjectDetailViewProps {
  project: ProjectType & {
    progressNotes?: ProgressNote[];
  };
  isMobile: boolean;
  navigationState?: {
    from?: string;
    randomizerState?: {
      selectedProjects: string[];
      shareUrl: string;
    };
  };
  onStatusChange: (status: ProjectStatus) => void;
  statusTriggerRef?: RefObject<HTMLButtonElement | null>;
  onUpdateNotes: (notes: string) => Promise<void>;
  onArchive: () => void;
  onDelete: () => void;
  navigateToEdit: () => void;
  isSubmitting?: boolean;
  savingStatus?: boolean;
  user: PocketBaseUser | null;
}

const ProjectActionsMenu = ({
  open,
  onOpenChange,
  onArchive,
  onDeleteSelect,
  isSubmitting,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onArchive: () => void;
  onDeleteSelect: (event: Event) => void;
  isSubmitting: boolean;
}) => (
  <DropdownMenu open={open} onOpenChange={onOpenChange}>
    <DropdownMenuTrigger asChild>
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        aria-label="More project actions"
        disabled={isSubmitting}
        className="text-muted-foreground hover:text-foreground min-h-11 min-w-11"
      >
        <MoreHorizontal className="size-[18px]" />
      </Button>
    </DropdownMenuTrigger>
    <DropdownMenuContent align="end" className="min-w-[180px]">
      <DropdownMenuItem onSelect={onArchive}>Archive project</DropdownMenuItem>
      <DropdownMenuItem
        onSelect={onDeleteSelect}
        className="text-destructive-text focus:text-destructive-text"
      >
        Delete project
      </DropdownMenuItem>
    </DropdownMenuContent>
  </DropdownMenu>
);

const ProjectDeleteDialog = ({
  open,
  onOpenChange,
  onDelete,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDelete: () => void;
}) => (
  <AlertDialog open={open} onOpenChange={onOpenChange}>
    <AlertDialogContent>
      <AlertDialogHeader>
        <AlertDialogTitle>Are you absolutely sure?</AlertDialogTitle>
        <AlertDialogDescription>
          This will permanently delete your project. This action cannot be undone.
        </AlertDialogDescription>
      </AlertDialogHeader>
      <AlertDialogFooter>
        <AlertDialogCancel>Cancel</AlertDialogCancel>
        <AlertDialogAction
          onClick={onDelete}
          className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
        >
          Delete
        </AlertDialogAction>
      </AlertDialogFooter>
    </AlertDialogContent>
  </AlertDialog>
);

const ProjectHeroImage = ({ project }: { project: ProjectType }) => (
  <div className="relative mx-auto w-full sm:max-w-[480px]">
    {!project.imageUrl && (
      <div className="bg-card border-border mb-3 flex aspect-[5/4] items-center justify-center rounded-2xl border px-5">
        <div className="flex max-w-[280px] flex-col items-center text-center">
          <p className="text-foreground text-lg font-semibold">No cover photo yet</p>
          <p className="text-muted-foreground mt-2 mb-5 text-sm leading-relaxed">
            Add a photo of your kit or work in progress.
          </p>
          <ProjectCoverImageEditor project={project} />
        </div>
      </div>
    )}
    <ProjectCoverViewer project={project} />
  </div>
);

const ProjectTitleBlock = ({ project }: { project: ProjectType }) => (
  <div className="min-w-0 flex-1">
    <h1
      className={cn(
        'font-handwritten text-foreground m-0 leading-[1.05] tracking-tight break-words',
        'text-3xl md:text-4xl'
      )}
    >
      {project.title || 'Untitled Project'}
    </h1>
    {!project.title && (
      <p className="text-destructive-text mt-1 text-xs">Warning: Project title is missing</p>
    )}
    <ProjectByline project={project} />
  </div>
);

const ProjectDetailView = ({
  project,
  isMobile,
  navigationState,
  onStatusChange,
  statusTriggerRef,
  onUpdateNotes,
  onArchive,
  onDelete,
  navigateToEdit,
  isSubmitting = false,
  savingStatus = false,
  user,
}: ProjectDetailViewProps) => {
  const relationEditors = useProjectKitRelations(project.id);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [actionsMenuOpen, setActionsMenuOpen] = useState(false);
  const navigate = useNavigate();
  const progressRegionRef = useRef<HTMLDivElement>(null);
  const composerInputRef = useRef<HTMLTextAreaElement>(null);
  const canLogProgress = ['progress', 'onhold', 'completed'].includes(project.status);
  const focusProgressComposer = () => {
    const region = progressRegionRef.current;
    const field = composerInputRef.current;
    field?.focus({ preventScroll: true });
    (field ?? region)?.scrollIntoView({ block: 'center', behavior: 'instant' });
  };

  const handleDeleteActionSelect = useCallback((event: Event) => {
    event.preventDefault();
    setActionsMenuOpen(false);
    requestAnimationFrame(() => {
      setDeleteDialogOpen(true);
    });
  }, []);

  const isFromRandomizer =
    navigationState?.from === 'randomizer' && Boolean(navigationState?.randomizerState);
  const randomizerHref = navigationState?.randomizerState?.shareUrl ?? '/randomizer';
  const fromOverview = navigationState?.from === 'overview';
  const hasReturnEntry = fromOverview || navigationState?.from === 'library';
  const destination = isFromRandomizer ? 'Randomizer' : fromOverview ? 'Overview' : 'Library';
  const backLabel = (
    <span className="truncate max-[360px]:sr-only">
      <span className="max-[460px]:sr-only">Back to </span>
      {destination}
    </span>
  );

  const handleBack = useCallback(() => {
    if (hasReturnEntry) navigate(-1);
    else navigate('/dashboard');
  }, [hasReturnEntry, navigate]);

  const note = (
    <section className="group/notes border-border/60 border-t pt-6">
      <SectionHeading className="mb-3">Note</SectionHeading>
      <ProjectNotes
        notes={project.generalNotes || ''}
        sessionDraftKey={sessionDraftKeys.projectNotes(project.id)}
        accountId={user?.id}
        onSave={onUpdateNotes}
        readOnly={isSubmitting}
        variant="pinned"
        emptyPlaceholder="Keep a note about this kit."
      />
    </section>
  );

  return (
    <div className="text-foreground">
      {/* Top bar: back link + edit + overflow */}
      <div className="bg-background/85 sticky top-[var(--site-header-total-height)] z-20 backdrop-blur-md">
        <div
          className={cn(
            'mx-auto flex items-center justify-between gap-4 py-3 max-[360px]:gap-1',
            isMobile ? 'px-4' : 'max-w-[1200px] px-7'
          )}
        >
          {isFromRandomizer ? (
            <Button
              asChild
              variant="ghost"
              size="sm"
              className="min-w-11 shrink gap-1.5 max-[360px]:size-11 max-[360px]:p-0 pointer-coarse:min-h-11"
            >
              <Link to={randomizerHref}>
                <ChevronLeft className="size-4" />
                {backLabel}
              </Link>
            </Button>
          ) : (
            <Button
              type="button"
              onClick={handleBack}
              variant="ghost"
              size="sm"
              className="min-h-11 min-w-11 shrink gap-1.5 max-[360px]:size-11 max-[360px]:p-0"
            >
              <ChevronLeft className="size-4" />
              {backLabel}
            </Button>
          )}
          <div className="flex items-center gap-1.5">
            {canLogProgress && (
              <Button type="button" size="sm" className="min-h-11" onClick={focusProgressComposer}>
                Log progress
              </Button>
            )}
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={navigateToEdit}
              disabled={isSubmitting}
              aria-label="Edit project"
              className="text-foreground min-h-11 px-2.5 font-medium"
            >
              Edit
            </Button>
            <ProjectActionsMenu
              open={actionsMenuOpen}
              onOpenChange={setActionsMenuOpen}
              onArchive={onArchive}
              onDeleteSelect={handleDeleteActionSelect}
              isSubmitting={isSubmitting}
            />
          </div>
        </div>
      </div>

      {isMobile ? (
        <div className="pb-16">
          <ProjectHeroImage project={project} />
          <div className="space-y-6 px-5 pt-6">
            <ProjectTitleBlock project={project} />
            <ProjectStatusSummary
              key={project.id}
              project={project}
              statusTriggerRef={statusTriggerRef}
              onStatusChange={onStatusChange}
              disabled={isSubmitting}
              savingStatus={savingStatus}
            />
            <div ref={progressRegionRef} className="border-border/60 border-t pt-5">
              <ProjectProgressNotes
                project={project}
                key={project.id}
                composerInputRef={composerInputRef}
              />
            </div>
            <ProjectKitAbout
              disabled={isSubmitting}
              project={project}
              relationEditors={relationEditors}
            />
            <ProjectKitTags project={project} />
            {note}
          </div>
        </div>
      ) : (
        <div className="mx-auto max-w-[1200px] px-7 pt-4 pb-20">
          <header className="border-border/60 mb-5 border-b pb-4">
            <ProjectTitleBlock project={project} />
          </header>
          <div className="grid grid-cols-[minmax(0,1fr)_320px] items-start gap-14">
            <div className="min-w-0">
              <div className="mb-6">
                <ProjectHeroImage project={project} />
              </div>
              <div ref={progressRegionRef}>
                <ProjectProgressNotes
                  project={project}
                  key={project.id}
                  composerInputRef={composerInputRef}
                />
              </div>
              <div className="mt-6">{note}</div>
            </div>
            <aside className="sticky top-[calc(var(--site-header-total-height)+5.5rem)] space-y-6 self-start">
              <ProjectStatusSummary
                key={project.id}
                project={project}
                statusTriggerRef={statusTriggerRef}
                onStatusChange={onStatusChange}
                disabled={isSubmitting}
                savingStatus={savingStatus}
              />
              <ProjectKitAbout
                disabled={isSubmitting}
                project={project}
                relationEditors={relationEditors}
              />
              <ProjectKitTags project={project} />
            </aside>
          </div>
        </div>
      )}

      <ProjectDeleteDialog
        open={deleteDialogOpen}
        onOpenChange={setDeleteDialogOpen}
        onDelete={onDelete}
      />
    </div>
  );
};

export default ProjectDetailView;
