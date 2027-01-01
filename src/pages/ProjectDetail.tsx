import { useCompletionStatusConfirmation } from '@/hooks/useCompletionStatusConfirmation';
import { getErrorMessage, hasErrorStatus } from '@/services/errors';
import { sessionDraftKeys } from '@/services/auth/sessionDraftKeys';
import { useState } from 'react';
import { usePostHog } from '@posthog/react';
import { useParams, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';
import { useBodyClass } from '@/hooks/useBodyClass';
import MainLayout from '@/components/layout/MainLayout';
import { useMobileDevice } from '@/hooks/use-mobile';
import { mobile } from '@/preview/mobile';
import { ProjectLibrary } from '@/preview/ProjectLibrary';
import { useProjectDetailQuery } from '@/hooks/queries/useProjectDetailQuery';
import ProjectEditDrawer from '@/components/projects/ProjectEditDrawer';
import { hasSessionDraft } from '@/services/auth/sessionRecovery';
import { ProjectStatus, ProjectType } from '@/types/project';

import LoadingState from '@/components/projects/LoadingState';
import ProjectNotFound from '@/components/projects/ProjectNotFound';
import ProjectDetailView from '@/components/projects/ProjectDetailView';
import { ProjectContentErrorBoundary } from '@/components/error/ComponentErrorBoundaries';
import { useAppReady } from '@/hooks/useAppReady';
import { usePageMetadata } from '@/hooks/usePageMetadata';
import {
  useArchiveProjectMutation,
  useDeleteProjectMutation,
  useUpdateProjectNotesSectionMutation,
} from '@/hooks/mutations/useProjectDetailMutations';
import { useUpdateProjectStatus } from '@/hooks/mutations/useUpdateProjectStatus';
import { notify } from '@/lib/notifications';
import { AnalyticsEvent } from '@/services/analytics-events';
import { runPostWriteEffect } from '@/hooks/mutations/runPostWriteEffect';
import { createLogger } from '@/utils/logger';
import {
  getProjectSaveErrorMessage,
  isUncertainProjectSaveError,
} from '@/utils/project/projectSaveError';
import { PROJECT_STATUS_LABEL } from '@/utils/statusColors';

const logger = createLogger('ProjectDetail');

const ProjectDetail = () => {
  const posthog = usePostHog();
  useAppReady();
  const { id } = useParams<{ id: string }>();
  const projectId = id || '';
  const location = useLocation();
  const navigate = useNavigate();
  const { isMobile, width, height } = useMobileDevice();
  const split = mobile && width >= 1080 && height >= 540;
  useBodyClass('has-project-pane', split);
  const { user, isAuthenticated, initialCheckComplete, isLoading: authLoading } = useAuth();
  const [editDrawerOpen, setEditDrawerOpen] = useState(() =>
    user?.id ? hasSessionDraft(sessionDraftKeys.projectEdit(projectId, 'drawer'), user.id) : false
  );

  const navigationState = location.state as {
    fromNavigation?: boolean;
    projectId?: string;
    projectData?: ProjectType;
    from?: string;
    randomizerState?: {
      selectedProjects: string[];
      shareUrl: string;
    };
  } | null;

  const hasOptimisticData =
    navigationState?.fromNavigation &&
    navigationState?.projectData &&
    navigationState?.projectId === projectId &&
    navigationState.projectData.id === projectId &&
    Boolean(user?.id) &&
    navigationState.projectData.userId === user?.id;

  const {
    data: project,
    isLoading: loading,
    error: loadError,
  } = useProjectDetailQuery(projectId, isAuthenticated, initialCheckComplete);
  const { requestChange, dialog, triggerRef } = useCompletionStatusConfirmation();
  const updateStatusMutation = useUpdateProjectStatus();
  const updateNotesMutation = useUpdateProjectNotesSectionMutation();
  const archiveProjectMutation = useArchiveProjectMutation();
  const deleteProjectMutation = useDeleteProjectMutation();

  const submitting =
    updateStatusMutation.isPending ||
    updateNotesMutation.isPending ||
    archiveProjectMutation.isPending ||
    deleteProjectMutation.isPending;

  const handleUpdateStatus = async (newStatus: ProjectStatus): Promise<boolean> => {
    if (!projectId || !project) return false;
    return requestChange(project.status, newStatus, project.dateCompleted, async () => {
      try {
        await updateStatusMutation.mutateAsync({
          projectId,
          nextStatus: newStatus,
          currentStatus: project.status,
          expectedRevision: project.revision ?? 0,
        });
        runPostWriteEffect(logger, 'Project status analytics failed after save', () => {
          posthog.capture(AnalyticsEvent.PROJECT_STATUS_CHANGED, {
            new_status: newStatus,
            surface: 'project_detail',
          });
        });
        notify({
          kind: 'info',
          title: 'Status updated',
          description: `Kit status changed to ${PROJECT_STATUS_LABEL[newStatus]}`,
        });
        return true;
      } catch (error) {
        const uncertain = isUncertainProjectSaveError(error);
        notify({
          kind: uncertain ? 'warning' : 'error',
          title: uncertain ? 'Save not confirmed' : 'Failed to update project status',
          description: uncertain ? getProjectSaveErrorMessage(error) : getErrorMessage(error),
        });
        return false;
      }
    });
  };

  const handleUpdateNotes = async (newNotes: string): Promise<void> => {
    if (!projectId) return;
    await updateNotesMutation.mutateAsync({ projectId, notes: newNotes });
  };

  const handleArchive = async (): Promise<boolean> => {
    if (!projectId) return false;

    try {
      await archiveProjectMutation.mutateAsync({ projectId });
      posthog.capture(AnalyticsEvent.PROJECT_ARCHIVED);
      notify({
        kind: 'info',
        title: 'Project archived',
      });
      navigate('/dashboard', { replace: true });
      return true;
    } catch (error) {
      notify({
        kind: 'error',
        title: 'Archive project failed',
        description: error instanceof Error ? error.message : 'Failed to archive project',
      });
      return false;
    }
  };

  const handleDelete = async (): Promise<boolean> => {
    if (!projectId) return false;

    try {
      await deleteProjectMutation.mutateAsync({ projectId, title: project?.title });
      posthog.capture(AnalyticsEvent.PROJECT_DELETED);
      notify({
        kind: 'info',
        title: 'Project deleted',
      });
      navigate('/dashboard', { replace: true });
      return true;
    } catch (error) {
      notify({
        kind: 'error',
        title: 'Delete project failed',
        description: error instanceof Error ? error.message : 'Failed to delete project',
      });
      return false;
    }
  };

  const navigateToEdit = async () => {
    setEditDrawerOpen(true);
  };

  // Use optimistic data while loading if available
  const effectiveProject = project || (hasOptimisticData ? navigationState?.projectData : null);
  const effectiveLoading = loading && !hasOptimisticData;
  // Status 0 means no answer from the server, so we can't know whether the kit exists.
  const connected = navigator.onLine && !hasErrorStatus(loadError, 0);
  const pageTitle = effectiveProject
    ? `${effectiveProject.title || 'Untitled project'} | Organized Glitter`
    : !effectiveLoading && isAuthenticated && initialCheckComplete && connected
      ? 'Project not found | Organized Glitter'
      : 'Project details | Organized Glitter';
  usePageMetadata({ title: pageTitle });

  if (effectiveLoading || authLoading || !initialCheckComplete) {
    return (
      <MainLayout>
        <LoadingState />
      </MainLayout>
    );
  }

  if (
    !effectiveProject &&
    !loading &&
    !hasOptimisticData &&
    isAuthenticated &&
    initialCheckComplete &&
    connected
  ) {
    return (
      <MainLayout>
        <ProjectNotFound />
      </MainLayout>
    );
  }

  if (!effectiveProject) {
    return (
      <MainLayout>
        <LoadingState />
      </MainLayout>
    );
  }

  return (
    <MainLayout>
      {dialog}
      {split && user && <ProjectLibrary userId={user.id} projectId={projectId} />}
      <div className={split ? 'text-foreground preview-project-pane' : 'text-foreground'}>
        <ProjectContentErrorBoundary projectId={projectId}>
          <ProjectDetailView
            key={effectiveProject.id}
            project={effectiveProject}
            isMobile={isMobile || (mobile && width < 1460)}
            navigationState={
              navigationState
                ? {
                    from: navigationState.from,
                    randomizerState: navigationState.randomizerState,
                  }
                : undefined
            }
            statusTriggerRef={triggerRef}
            onStatusChange={handleUpdateStatus}
            onUpdateNotes={handleUpdateNotes}
            onArchive={handleArchive}
            onDelete={handleDelete}
            navigateToEdit={navigateToEdit}
            isSubmitting={submitting}
            savingStatus={updateStatusMutation.isPending}
            user={user}
          />
        </ProjectContentErrorBoundary>
        {editDrawerOpen ? (
          <ProjectEditDrawer
            key={`${user?.id ?? 'signed-out'}:${projectId}`}
            projectId={projectId}
            isOpen={editDrawerOpen}
            onOpenChange={setEditDrawerOpen}
          />
        ) : null}
      </div>
    </MainLayout>
  );
};

export default ProjectDetail;
