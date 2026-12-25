import { notify } from '@/lib/notifications';
import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { findLibraryMatches, parseCsvFileToProjects, ParsedCsvData } from '@/utils/csv/csvImport';
import { useImportCreateProject } from '@/hooks/useImportCreateProject';

import { ProjectCreateDTO } from '@/types/project';
import { isAuthenticated, getCurrentUser } from '@/services/auth';
import { PROJECT_IMAGE_MAX_FILE_SIZE } from '@/components/projects/ProgressNoteForm/constants';
import { createLogger } from '@/utils/logger';
import { AnalyticsEvent } from '@/services/analytics-events';
import {
  captureImportExportEvent,
  captureImportExportException,
  getDurationMs,
  getImportExportStatus,
} from '@/features/import-export/importExportTelemetry';
import { TAG_COLOR_PALETTE } from '@/utils/ui/tagColors'; // For default tag color
import { ImportTagsService } from '@/services/pocketbase/importTags.service';
import { createTagOrReuseMatch, planImportTags } from '@/utils/tagNames';
import { createErrorResponse, createSuccessResponse } from '@/types/shared';

const logger = createLogger('ProjectImport');
import { generateUniqueSlug } from '@/utils/ui/slugify';
import { validateProjectData, validateTagNames, ValidationIssue } from '@/utils/csv/csvValidation';
import {
  analyzeCSVFile,
  generateColumnValidationMessage,
  ColumnAnalysisResult,
} from '@/utils/csv/csvColumnAnalysis';
import {
  mapDacProjectToCreateDTO,
  markDacDuplicateProjects,
  parseDacCsvFile,
} from '@/features/import-export/csv/dacImport';
import {
  invalidateImportExportQueries,
  refreshImportExportQueriesBestEffort,
} from '@/features/import-export/archive/importInvalidation';
import { projectsService } from '@/services/pocketbase/projects.service';
import { captureSessionIdentity } from '@/services/auth/sessionIdentity';
import { isSessionChangedError } from '@/services/auth/sessionRecovery';
import {
  assertImportSession,
  importSessionRequest,
} from '@/features/import-export/csv/importSession';

const DEFAULT_TAG_COLOR_HEX = TAG_COLOR_PALETTE[0].hex; // Default color for new tags

interface ImportStats {
  successful: number;
  failed: number;
  total: number;
  skipped?: number;
  skippedRows?: Array<{ row: number; title?: string }>;
  errors: string[];
  tagWarnings: string[];
  validationIssues: ValidationIssue[];
  columnAnalysis?: ColumnAnalysisResult;
  currentProject?: string;
}

const emptyStats: ImportStats = {
  successful: 0,
  failed: 0,
  total: 0,
  errors: [],
  tagWarnings: [],
  validationIssues: [],
};

export const useProjectImport = () => {
  const queryClient = useQueryClient();
  const [loading, setLoading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [importStats, setImportStats] = useState<ImportStats>(emptyStats);
  const stopChangedSession = (error: unknown) => {
    if (!isSessionChangedError(error)) return false;
    const message = 'Session changed. Check your library before restarting the import.';
    setImportStats({ ...emptyStats, errors: [message] });
    setProgress(0);
    notify({ kind: 'error', title: 'Import stopped', description: message });
    return true;
  };

  const { createProject } = useImportCreateProject();

  const importProjectsFromCSV = async (file: File): Promise<boolean> => {
    if (!file) {
      notify({
        kind: 'error',
        title: 'No file selected',
        description: 'Please select a CSV file to import',
      });
      return false;
    }

    // Check file type
    if (!file.name.toLowerCase().endsWith('.csv')) {
      notify({
        kind: 'error',
        title: 'Invalid file type',
        description: 'Please select a CSV file',
      });
      return false;
    }

    // Check file size
    const MAX_SIZE = PROJECT_IMAGE_MAX_FILE_SIZE;
    const MAX_SIZE_MB = MAX_SIZE / (1024 * 1024);
    if (file.size > MAX_SIZE) {
      notify({
        kind: 'error',
        title: 'File too large',
        description: `Maximum file size is ${MAX_SIZE_MB}MB`,
      });
      return false;
    }

    // Get current user first
    if (!isAuthenticated()) {
      notify({
        kind: 'error',
        title: 'Authentication error',
        description: 'Please log in to import projects',
      });
      return false;
    }

    const user = getCurrentUser();
    if (!user) {
      notify({
        kind: 'error',
        title: 'Authentication error',
        description: 'Please log in to import projects',
      });
      return false;
    }

    const sessionIdentity = captureSessionIdentity();
    const request = <T>(operation: () => Promise<T>) =>
      importSessionRequest(sessionIdentity, operation);

    setLoading(true);
    setProgress(0);
    const startedAt = Date.now();
    setImportStats(emptyStats);
    captureImportExportEvent(AnalyticsEvent.IMPORT_STARTED, { source: 'organized_csv' });

    try {
      // Step 1: Analyze CSV columns before parsing
      logger.debug('Analyzing CSV column structure...');
      const columnAnalysis = await request(() => analyzeCSVFile(file));
      const validationMessage = generateColumnValidationMessage(columnAnalysis);

      // Log column analysis results
      logger.debug('CSV column analysis complete', {
        detectedColumns: columnAnalysis.detectedColumns.length,
        missingRequired: columnAnalysis.missingRequired.length,
        missingOptional: columnAnalysis.missingOptional.length,
        unmappedColumns: columnAnalysis.unmappedColumns.length,
        hasAllRequired: columnAnalysis.summary.hasAllRequired,
        canProceed: validationMessage.canProceed,
      });

      // Check if we can proceed with import
      if (!validationMessage.canProceed) {
        captureImportExportEvent(AnalyticsEvent.IMPORT_COMPLETED, {
          source: 'organized_csv',
          status: 'failed',
          reason: 'invalid_columns',
          errors: 1,
          duration_ms: getDurationMs(startedAt),
        });
        notify({
          kind: 'error',
          title: 'CSV validation failed',
          description: validationMessage.message,
        });
        setLoading(false);
        return false;
      }

      // Show column validation feedback
      if (validationMessage.severity === 'warning') {
        notify({
          kind: 'info',
          title: 'Column mapping notice',
          description: validationMessage.message,
        });
      } else if (validationMessage.severity === 'success') {
        notify({
          kind: 'info',
          title: 'Column analysis complete',
          description: validationMessage.message,
        });
      }

      // Update import stats with column analysis
      setImportStats(prev => ({ ...prev, columnAnalysis }));

      // Debug CSV tag parsing (ORG-36)
      logger.debug('Running CSV tag debug analysis...');
      // logCSVTagDebugInfo removed for PocketBase migration

      // Step 2: Parse CSV file directly using Papa Parse with progress callback
      const { projects: parsedCsvProjects }: ParsedCsvData = await request(() =>
        parseCsvFileToProjects(file, parseProgress => {
          // Papa Parse progress is for parsing, we'll map it to ~10% of total progress initially
          const mappedProgress = Math.round(parseProgress * 0.1);
          setProgress(mappedProgress);
        })
      );

      if (!parsedCsvProjects || parsedCsvProjects.length === 0) {
        captureImportExportEvent(AnalyticsEvent.IMPORT_COMPLETED, {
          source: 'organized_csv',
          status: 'failed',
          reason: 'no_valid_rows',
          errors: 1,
          duration_ms: getDurationMs(startedAt),
        });
        notify({
          kind: 'error',
          title: 'No valid projects found',
          description: 'Please check your CSV format and try again',
        });
        setLoading(false);
        return false;
      }

      // Convert parsed projects to ProjectCreateDTO format with validation
      let allValidationIssues: ValidationIssue[] = [];
      const projectsToCreate: ProjectCreateDTO[] = parsedCsvProjects.map(
        (parsedProject): ProjectCreateDTO => {
          // Validate and normalize project data
          const projectValidation = validateProjectData({
            title: parsedProject.title,
            drillShape: parsedProject.drillShape,
            status: parsedProject.status,
            kitCategory: parsedProject.kitCategory,
            datePurchased: parsedProject.datePurchased,
            dateReceived: parsedProject.dateReceived,
            dateStarted: parsedProject.dateStarted,
            dateCompleted: parsedProject.dateCompleted,
            generalNotes: parsedProject.generalNotes,
            canvasType: parsedProject.canvasType,
            drillType: parsedProject.drillType,
            sourceUrl: parsedProject.sourceUrl,
          });

          // Add validation issues to our tracking
          allValidationIssues.push(
            ...projectValidation.issues.map(issue => ({ ...issue, row: parsedProject.csvRow }))
          );

          return {
            userId: user.id,
            title: projectValidation.correctedData.title || 'Untitled Project',
            company: parsedProject.company,
            artist: parsedProject.artist,
            drillShape: projectValidation.correctedData.drillShape ?? undefined,
            width: parsedProject.width,
            height: parsedProject.height,
            status: projectValidation.correctedData.status,
            datePurchased: projectValidation.correctedData.datePurchased ?? undefined,
            dateReceived: projectValidation.correctedData.dateReceived ?? undefined,
            dateStarted: projectValidation.correctedData.dateStarted ?? undefined,
            dateCompleted: projectValidation.correctedData.dateCompleted ?? undefined,
            generalNotes: projectValidation.correctedData.generalNotes ?? undefined,
            imageUrl: parsedProject.imageUrl,
            sourceUrl: projectValidation.correctedData.sourceUrl ?? undefined,
            totalDiamonds: parsedProject.totalDiamonds,
            colorCount: parsedProject.colorCount,
            kitCategory: projectValidation.correctedData.kitCategory,
          };
        }
      );

      const libraryMatches = findLibraryMatches(
        projectsToCreate.map((project, index) => ({
          ...project,
          // Matches persistence, which saves the company "other" as no company
          company: project.company === 'other' ? undefined : project.company,
          originalTitle: parsedCsvProjects[index].title,
        })),
        await request(() => projectsService.getLibraryMatchFields(user.id))
      );
      const skippedRows = parsedCsvProjects
        .filter((_, index) => libraryMatches[index])
        .map(({ csvRow, title }) => ({ row: csvRow, title }));
      const skippedRowNumbers = new Set(skippedRows.map(({ row }) => row));
      allValidationIssues = allValidationIssues.filter(
        issue => !issue.row || !skippedRowNumbers.has(issue.row)
      );
      const attemptedRows = parsedCsvProjects.filter((_, index) => !libraryMatches[index]);
      const attemptedTagNames = Array.from(
        new Set(attemptedRows.flatMap(row => row.tagNames || []))
      );
      const skipped = skippedRows.length;

      // --- BEGIN BATCH TAG PROCESSING ---
      logger.debug('Starting batch tag processing...', {
        attemptedTagNamesCount: attemptedTagNames.length,
      });

      // Get existing tags first to include them in validation. With nothing to
      // import, skip tag work so a tag lookup failure cannot fail the import.
      const existingUserTags =
        attemptedRows.length > 0
          ? await request(() => ImportTagsService.listUserTags(user.id))
          : [];

      // Combine CSV tag names with existing tag names for validation
      const allTagNamesForValidation = [...attemptedTagNames, ...existingUserTags.map(t => t.name)];

      // Validate all tag names (CSV + existing)
      const tagValidationResult = validateTagNames(allTagNamesForValidation);
      allValidationIssues.push(...tagValidationResult.issues);

      // Use validated tag names
      const validatedTagNamesMap = new Map(
        tagValidationResult.validatedTags.map(({ original, normalized }) => [original, normalized])
      );

      const normalizeTagName = (name: string) => validatedTagNamesMap.get(name) || name;
      const {
        resolveTagId,
        addTag,
        namesToCreate: newTagNamesToCreate,
      } = planImportTags(existingUserTags, attemptedTagNames, normalizeTagName);
      const currentTagWarnings: string[] = []; // Use a local var for warnings during this phase

      try {
        logger.debug('Built tag name map from existing tags.', {
          count: existingUserTags.length,
        });

        logger.debug('Identified new tags to create.', {
          count: newTagNamesToCreate.length,
          newTagNamesToCreate,
        });

        // Update progress after fetching existing tags (e.g., to 15%)
        setProgress(15);

        let createdTagsCount = 0;
        for (const tagName of newTagNamesToCreate) {
          try {
            // Create a function to check if slug exists for this user
            const checkSlugExists = async (slug: string): Promise<boolean> => {
              try {
                return await request(() => ImportTagsService.slugExists(user.id, slug));
              } catch (error) {
                if (isSessionChangedError(error)) throw error;
                // If error checking, assume it DOES exist to prevent duplicate creation
                // This conservative approach avoids duplicate slugs at the cost of potentially
                // generating a longer slug than necessary
                logger.warn(
                  `Error checking slug existence for "${slug}", assuming it exists to prevent duplicates:`,
                  error
                );
                return true;
              }
            };

            // Generate unique slug for this user
            const uniqueSlug = await generateUniqueSlug(tagName, checkSlugExists);

            const newTagData = {
              name: tagName,
              slug: uniqueSlug,
              color: DEFAULT_TAG_COLOR_HEX,
            };
            const toResponse = async <T>(operation: () => Promise<T>) => {
              try {
                return createSuccessResponse(await request(operation));
              } catch (error) {
                if (isSessionChangedError(error)) throw error;
                return createErrorResponse(error as Error);
              }
            };
            const created = await createTagOrReuseMatch(
              tagName,
              () =>
                toResponse(() => ImportTagsService.createTag({ ...newTagData, userId: user.id })),
              () => toResponse(() => ImportTagsService.listUserTags(user.id))
            );
            if (created.status === 'error') throw created.error;
            const createdTag = created.data;
            addTag(createdTag);
            createdTagsCount++;
            logger.debug(`Successfully created new tag: ${tagName}`, {
              id: createdTag.id,
              slug: uniqueSlug,
            });
          } catch (tagCreateError) {
            if (isSessionChangedError(tagCreateError)) throw tagCreateError;
            logger.error(`Failed to pre-create new tag: ${tagName}`, tagCreateError);
            currentTagWarnings.push(
              `Failed to pre-create tag: ${tagName} (${tagCreateError instanceof Error ? tagCreateError.message : 'Unknown error'})`
            );
          }
          // Update progress during new tag creation (e.g., 15% to 25%)
          setProgress(Math.round(15 + (createdTagsCount / (newTagNamesToCreate.length || 1)) * 10));
        }
        logger.debug('Finished creating new tags and updated map.', {
          createdCount: createdTagsCount,
        });
      } catch (batchTagError) {
        if (isSessionChangedError(batchTagError)) throw batchTagError;
        logger.error('Error during batch tag processing:', batchTagError);
        currentTagWarnings.push(
          `Critical error during batch tag processing: ${batchTagError instanceof Error ? batchTagError.message : 'Unknown error'}`
        );
        // Decide if to proceed or halt; for now, we'll add to warnings and proceed
      }
      // --- END BATCH TAG PROCESSING ---

      const projectsToImport: ProjectCreateDTO[] = projectsToCreate
        .filter((_, index) => !libraryMatches[index])
        .map((project, index) => ({
          ...project,
          tagIds: [...new Set((attemptedRows[index].tagNames || []).map(resolveTagId))].filter(
            (id): id is string => !!id
          ),
        }));

      const totalProjects = projectsToCreate.length;
      setImportStats(prev => ({ ...prev, total: totalProjects, skipped, skippedRows }));

      // Import each project
      let successCount = 0;
      let failedCount = 0;
      const errors: string[] = [];
      // Initialize tagWarnings with any from the batch processing phase
      let tagWarnings: string[] = [...currentTagWarnings];

      // Start project import progress from ~25% (10% parsing, 15% tag batching)
      const baseProgressForProjectLoop = 25;

      for (let i = 0; i < projectsToImport.length; i++) {
        assertImportSession(sessionIdentity);
        const project = projectsToImport[i];

        // Update current project being imported
        setImportStats(prev => ({ ...prev, currentProject: project.title }));

        try {
          const result = await request(() => createProject(project, sessionIdentity));
          successCount++;

          // Check for tag linking issues from createProject
          if (result.tagImportResult && result.tagImportResult.failedTags > 0) {
            tagWarnings = [
              ...tagWarnings,
              ...result.tagImportResult.errors.map(error => `Project "${project.title}": ${error}`),
            ];
          }
        } catch (error) {
          if (isSessionChangedError(error)) throw error;
          logger.error(`Error importing project at index ${i}:`, error);
          failedCount++;

          const errorMessage =
            error instanceof Error
              ? error.message
              : `Failed to import project "${project.title || 'Untitled'}"`;

          errors.push(errorMessage);
        }

        // Update progress (remaining 75% for creating projects)
        const importProgress = Math.round(
          baseProgressForProjectLoop +
            ((i + 1) / projectsToImport.length) * (100 - baseProgressForProjectLoop)
        );
        setProgress(importProgress);

        setImportStats({
          successful: successCount,
          failed: failedCount,
          total: totalProjects,
          skipped,
          skippedRows,
          errors,
          tagWarnings,
          validationIssues: allValidationIssues,
          columnAnalysis,
          currentProject: project.title,
        });

        if (i < projectsToImport.length - 1) {
          await new Promise(resolve => setTimeout(resolve, 200)); // Reduced delay, as tag creation is batched
        }
      }

      setProgress(100);
      setImportStats({
        successful: successCount,
        failed: failedCount,
        total: totalProjects,
        skipped,
        skippedRows,
        errors,
        tagWarnings,
        validationIssues: allValidationIssues,
        columnAnalysis,
      });

      const skippedMessage = `Skipped ${skipped} ${skipped === 1 ? 'row' : 'rows'} already in your library.`;
      let successMessage =
        projectsToImport.length === 0
          ? skippedMessage
          : `Imported ${successCount} of ${projectsToImport.length} projects. View them in your library.`;
      if (skipped > 0 && projectsToImport.length > 0) {
        successMessage += ` ${skippedMessage}`;
      }

      if (allValidationIssues.length > 0) {
        successMessage += ` Validation issues: ${allValidationIssues.length}. See details below.`;
      }
      if (tagWarnings.length > 0) {
        successMessage += ' See tag warnings below.';
      }

      const mappedColumns = columnAnalysis.detectedColumns.length;
      if (mappedColumns > 0 && projectsToImport.length > 0) {
        successMessage += ` Mapped ${mappedColumns} CSV columns.`;
      }

      captureImportExportEvent(AnalyticsEvent.IMPORT_COMPLETED, {
        source: 'organized_csv',
        status: getImportExportStatus({
          success: failedCount === 0,
          records: successCount,
          errors: failedCount,
          warnings: tagWarnings.length + allValidationIssues.length,
        }),
        records: successCount,
        skipped,
        errors: failedCount,
        warnings: tagWarnings.length + allValidationIssues.length,
        duration_ms: getDurationMs(startedAt),
      });

      const allFailed = successCount === 0 && failedCount > 0;
      if (allFailed) {
        notify({
          kind: 'error',
          title: 'Import failed',
          description: 'No new projects were saved. Check the errors below and try again.',
        });
      } else {
        notify({ kind: 'info', title: 'Import complete', description: successMessage });
      }

      if (tagWarnings.length > 0) {
        logger.warn('Tag processing/linking warnings:', { tagWarnings });
      }

      if (allValidationIssues.length > 0) {
        logger.warn('Data validation issues corrected:', {
          validationIssues: allValidationIssues.map(issue => ({
            field: issue.field,
            severity: issue.severity,
            message: issue.message,
            originalValue: issue.originalValue,
            correctedValue: issue.correctedValue,
          })),
        });
      }

      await refreshImportExportQueriesBestEffort(
        () =>
          invalidateImportExportQueries(queryClient, [], {
            exceptionSource: 'organized_csv_import',
          }),
        'organized_csv_import'
      );

      return !allFailed;
    } catch (error) {
      if (stopChangedSession(error)) return false;
      logger.error('Import error:', error);
      captureImportExportException(error, {
        source: 'organized_csv_import',
        operation: 'import_organized_csv',
        status: 'failed',
        failed_count: 1,
      });
      captureImportExportEvent(AnalyticsEvent.IMPORT_COMPLETED, {
        source: 'organized_csv',
        status: 'failed',
        errors: 1,
        duration_ms: getDurationMs(startedAt),
      });

      notify({
        kind: 'error',
        title: 'Import failed',
        description: error instanceof Error ? error.message : 'Failed to import projects',
      });

      setImportStats(prev => ({
        ...prev,
        errors: [
          ...prev.errors,
          error instanceof Error ? error.message : 'Unknown error during import',
        ],

        tagWarnings: [],
        validationIssues: [],
        columnAnalysis: prev.columnAnalysis, // Preserve column analysis if it was completed
        currentProject: undefined, // Clear current project on error
      }));

      return false;
    } finally {
      setLoading(false);
    }
  };

  const importDacProjectsFromCSV = async (file: File): Promise<boolean> => {
    if (!file) {
      notify({
        kind: 'error',
        title: 'No file selected',
        description: 'Please select a Diamond Art Club CSV file to import',
      });
      return false;
    }

    if (!file.name.toLowerCase().endsWith('.csv')) {
      notify({
        kind: 'error',
        title: 'Invalid file type',
        description: 'Please select a CSV file',
      });
      return false;
    }

    if (!isAuthenticated()) {
      notify({
        kind: 'error',
        title: 'Authentication error',
        description: 'Please log in to import projects',
      });
      return false;
    }

    const user = getCurrentUser();
    if (!user) {
      notify({
        kind: 'error',
        title: 'Authentication error',
        description: 'Please log in to import projects',
      });
      return false;
    }

    const sessionIdentity = captureSessionIdentity();
    const request = <T>(operation: () => Promise<T>) =>
      importSessionRequest(sessionIdentity, operation);

    setLoading(true);
    setProgress(0);
    const startedAt = Date.now();
    setImportStats(emptyStats);
    captureImportExportEvent(AnalyticsEvent.IMPORT_STARTED, { source: 'dac_csv' });

    try {
      const preview = await request(() => parseDacCsvFile(file));
      if (preview.projects.length === 0) {
        captureImportExportEvent(AnalyticsEvent.DAC_IMPORT_COMPLETED, {
          source: 'dac_csv',
          status: 'failed',
          reason: 'no_valid_rows',
          errors: 1,
          duration_ms: getDurationMs(startedAt),
        });
        notify({
          kind: 'error',
          title: 'No DAC products found',
          description: 'No products could be imported from this Diamond Art Club CSV file.',
        });
        return false;
      }

      const existingProjects = await request(() => projectsService.getAllForUser(user.id));
      const projectsWithDuplicateStatus = markDacDuplicateProjects(
        preview.projects,
        existingProjects
      );
      const duplicateCount = projectsWithDuplicateStatus.filter(project =>
        Boolean(project.duplicateReason)
      ).length;
      const projectsToCreate = projectsWithDuplicateStatus
        .filter(project => !project.duplicateReason)
        .map(project => mapDacProjectToCreateDTO(project, user.id));

      let successful = 0;
      let failed = 0;
      const errors: string[] = [];

      setImportStats(prev => ({
        ...prev,
        total: preview.projects.length,
        skipped: duplicateCount,
      }));

      for (let i = 0; i < projectsToCreate.length; i++) {
        assertImportSession(sessionIdentity);
        const project = projectsToCreate[i];
        setImportStats(prev => ({ ...prev, currentProject: project.title }));

        try {
          await request(() => createProject(project, sessionIdentity));
          successful += 1;
        } catch (error) {
          if (isSessionChangedError(error)) throw error;
          failed += 1;
          captureImportExportException(error, {
            source: 'dac_import',
            operation: 'import_dac_project',
            status: successful > 0 ? 'partial' : 'failed',
            failed_count: failed,
          });
          errors.push(
            error instanceof Error ? error.message : `Failed to import "${project.title}"`
          );
        }

        setProgress(Math.round(((i + 1) / projectsToCreate.length) * 100));
        setImportStats({
          successful,
          failed,
          total: preview.projects.length,
          skipped: duplicateCount,
          errors,
          tagWarnings: [],
          validationIssues: [],
          currentProject: project.title,
        });
      }

      setImportStats(prev => ({ ...prev, currentProject: undefined }));
      await refreshImportExportQueriesBestEffort(
        () =>
          invalidateImportExportQueries(queryClient, [], {
            exceptionSource: 'dac_import',
          }),
        'dac_import'
      );
      assertImportSession(sessionIdentity);
      captureImportExportEvent(AnalyticsEvent.DAC_IMPORT_COMPLETED, {
        source: 'dac_csv',
        status: getImportExportStatus({
          success: failed === 0,
          records: successful,
          errors: failed,
        }),
        records: successful,
        skipped: duplicateCount,
        errors: failed,
        duration_ms: getDurationMs(startedAt),
      });

      notify({
        kind: failed > 0 ? 'warning' : 'success',
        title: failed > 0 ? 'DAC import completed with errors' : 'DAC import complete',
        description: `${successful} project${successful === 1 ? '' : 's'} imported from Diamond Art Club. ${duplicateCount} duplicate${duplicateCount === 1 ? '' : 's'} skipped.`,
      });

      return successful > 0 || duplicateCount > 0;
    } catch (error) {
      if (stopChangedSession(error)) return false;
      const message = error instanceof Error ? error.message : 'Failed to import DAC CSV';
      logger.error('DAC import error:', error);
      captureImportExportException(error, {
        source: 'dac_import',
        operation: 'import_dac_csv',
        status: 'failed',
        failed_count: 1,
      });
      captureImportExportEvent(AnalyticsEvent.DAC_IMPORT_COMPLETED, {
        source: 'dac_csv',
        status: 'failed',
        errors: 1,
        duration_ms: getDurationMs(startedAt),
      });
      notify({ kind: 'error', title: 'DAC import failed', description: message });
      setImportStats(prev => ({
        ...prev,
        errors: [...prev.errors, message],
        currentProject: undefined,
      }));
      return false;
    } finally {
      setLoading(false);
    }
  };

  return {
    importProjectsFromCSV,
    importDacProjectsFromCSV,
    loading,
    progress,
    importStats,
  };
};
