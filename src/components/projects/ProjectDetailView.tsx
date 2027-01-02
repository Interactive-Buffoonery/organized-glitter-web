import { prefersPhotoSourceList } from '@/utils/ui/deviceDetection';
import { useProgressNotesQuery } from '@/hooks/queries/useProgressNotes';
import { ItemCollectionsSection } from '@/features/collections/ItemCollectionsSection';
import { useCollectionReturn } from '@/features/collections/useCollectionReturn';
import { collectionsEnabled } from '@/features/collections/flags';
import { betaFeature } from '@/lib/releaseFeatures';
import { CanvasSections } from '@/features/kit-time/CanvasSections';
import { KitTime } from '@/features/kit-time/KitTime';
import { useMetadata } from '@/contexts/MetadataContext';
import { sessionDraftKeys } from '@/services/auth/sessionDraftKeys';
import { ArtworkActions, type PhotoRequest } from '@/components/shared/ArtworkActions';
import { lazy, Suspense, useState, useCallback, useRef, type RefObject } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ChevronLeft, MoreHorizontal } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { DetailToolbar } from '@/components/ui/detail-toolbar';
import { ProjectType, ProjectStatus, ProgressNote } from '@/types/project';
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

const KitChart = import.meta.env.OG_BETA_FEATURES
  ? lazy(() => import('@/features/kit-colors/KitChart'))
  : null;
const KitPhotos = lazy(() => import('./KitPhotos'));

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
  sections,
  onDeleteSelect,
  isSubmitting,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onArchive: () => void;
  sections?: { label: string; open: () => void; actionsRef: RefObject<HTMLButtonElement | null> };
  onDeleteSelect: (event: Event) => void;
  isSubmitting: boolean;
}) => (
  <DropdownMenu open={open} onOpenChange={onOpenChange}>
    <DropdownMenuTrigger asChild>
      <Button
        ref={sections?.actionsRef}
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
      {sections && (
        <DropdownMenuItem onSelect={sections.open} className="border-border/60 min-h-11 border-b">
          {sections.label}
        </DropdownMenuItem>
      )}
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

function EmptyKitCover({
  project,
  onOpen,
}: {
  project: ProjectType;
  onOpen: (request: PhotoRequest) => void;
}) {
  const notes = useProgressNotesQuery(project.id);
  const hasProgressPhoto = notes.data?.some(note => note.imageUrl && note.imageFilename);
  return (
    <ProjectCoverImageEditor
      project={project}
      sourceList={{
        chooseProgress: hasProgressPhoto ? () => onOpen({ mode: 'choose' }) : undefined,
      }}
    />
  );
}

const ProjectHeroImage = ({
  project,
  onOpen,
}: {
  project: ProjectType;
  onOpen: (request: PhotoRequest) => void;
}) => (
  <div className="relative mx-auto w-full sm:max-w-[490px]">
    {!project.imageUrl && !project.album?.length && (
      <div className="bg-card border-border mb-3 flex aspect-[5/4] items-center justify-center rounded-2xl border px-5">
        {prefersPhotoSourceList() ? (
          <EmptyKitCover project={project} onOpen={onOpen} />
        ) : (
          <div className="flex max-w-[280px] flex-col items-center gap-4 text-center">
            <p className="text-foreground text-lg font-semibold">No cover photo yet</p>
            <ProjectCoverImageEditor project={project} />
          </div>
        )}
      </div>
    )}
    <ProjectCoverViewer key={project.imageUrl} project={project} />
    <ArtworkActions kind="kit" onOpen={onOpen} />
  </div>
);

const ProjectTitleBlock = ({ project }: { project: ProjectType }) => {
  const { companies } = useMetadata();
  const website = companies.find(company => company.id === project.companyId)?.website_url;
  return (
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
      <ProjectByline project={project} companyWebsite={website} />
    </div>
  );
};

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
  const [photos, setPhotos] = useState<PhotoRequest | null>(null);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [actionsMenuOpen, setActionsMenuOpen] = useState(false);
  const [sectionsOpen, setSectionsOpen] = useState(false);
  const actionsRef = useRef<HTMLButtonElement>(null);
  const tracking = !!import.meta.env.OG_BETA_FEATURES && betaFeature('og-kit-time');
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
  const fromNotes = collectionsEnabled() && navigationState?.from === 'notes';
  const collectionReturn = useCollectionReturn(
    fromNotes ? '/notes' : '/collections',
    fromNotes ? 'notes' : 'collection'
  );
  const fromCollection = collectionsEnabled() && navigationState?.from === 'collection';
  const fromOverview = navigationState?.from === 'overview';
  const fromSearch = navigationState?.from === 'search';
  const hasReturnEntry = fromSearch || fromOverview || navigationState?.from === 'library';
  const destination = isFromRandomizer
    ? 'Randomizer'
    : fromSearch
      ? 'Search'
      : fromOverview
        ? 'Home'
        : fromNotes
          ? 'Notes'
          : fromCollection
            ? 'Collections'
            : 'Library';
  const backLabel = (
    <span className="truncate max-[360px]:sr-only">
      <span className="max-[460px]:sr-only">Back to </span>
      {destination}
    </span>
  );

  function handleBack() {
    if (fromCollection || fromNotes) collectionReturn.back();
    else if (hasReturnEntry) void navigate(-1);
    else void navigate('/dashboard');
  }

  const note = (
    <section className="min-w-0">
      <SectionHeading className="mb-3 pr-14">Notes about this kit</SectionHeading>
      <ProjectNotes
        notes={project.generalNotes || ''}
        sessionDraftKey={sessionDraftKeys.projectNotes(project.id)}
        accountId={user?.id}
        onSave={onUpdateNotes}
        readOnly={isSubmitting}
        placeholder="Add a note about this kit…"
      />
    </section>
  );

  return (
    <div className="text-foreground">
      <DetailToolbar>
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
              sections={
                tracking
                  ? {
                      label: project.canvasSections ? 'Canvas sections' : 'Set up canvas sections',
                      open: () => requestAnimationFrame(() => setSectionsOpen(true)),
                      actionsRef,
                    }
                  : undefined
              }
              onDeleteSelect={handleDeleteActionSelect}
              isSubmitting={isSubmitting}
            />
          </div>
        </div>
      </DetailToolbar>

      <div
        className={cn(
          'mx-auto grid max-w-[1200px] items-start gap-y-5',
          isMobile ? 'px-5 pb-16' : 'grid-cols-[minmax(0,1fr)_320px] gap-x-14 px-7 pt-4 pb-20'
        )}
      >
        <div className={isMobile ? '-mx-5 -mb-2' : 'col-start-1 row-start-2 min-w-0'}>
          <ProjectHeroImage project={project} onOpen={setPhotos} />
        </div>
        <header className={cn('min-w-0', !isMobile && 'col-span-2 row-start-1')}>
          <ProjectTitleBlock project={project} />
        </header>
        <aside
          className={cn(
            'divide-border/60 min-w-0 divide-y *:py-6 *:first:pt-0',
            !isMobile && 'col-start-2 row-span-2 row-start-2'
          )}
        >
          {tracking && (
            <div key={project.userId + project.id} className="mb-[13px] pb-2!">
              <KitTime project={project} />
              <CanvasSections
                project={project}
                open={sectionsOpen}
                onOpenChange={setSectionsOpen}
                actionsRef={actionsRef}
              />
            </div>
          )}
          <ProjectStatusSummary
            key={project.id}
            project={project}
            statusTriggerRef={statusTriggerRef}
            onStatusChange={onStatusChange}
            disabled={isSubmitting}
            savingStatus={savingStatus}
          />
          {KitChart && betaFeature('og-kit-colors') && (
            <Suspense fallback={null}>
              <KitChart key={project.userId + project.id} project={project} />
            </Suspense>
          )}
          {note}
          <ProjectKitTags project={project} />
          {user && collectionsEnabled() && (
            <ItemCollectionsSection
              user={user.id}
              item={{ kind: 'project', id: project.id, title: project.title }}
            />
          )}
          <ProjectKitAbout compact={isMobile} project={project} onEdit={navigateToEdit} />
        </aside>
        <div className="min-w-0" ref={progressRegionRef}>
          <ProjectProgressNotes
            project={project}
            key={project.id}
            composerInputRef={composerInputRef}
            onChoosePhoto={noteId => setPhotos({ mode: 'choose', noteId })}
          />
        </div>
      </div>

      {photos && (
        <Suspense fallback={null}>
          <KitPhotos
            key={project.id}
            project={project}
            request={photos}
            onLogProgress={canLogProgress ? focusProgressComposer : undefined}
            onClose={() => setPhotos(null)}
          />
        </Suspense>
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
