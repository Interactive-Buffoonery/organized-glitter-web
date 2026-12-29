import type { ProjectFormValues, ProjectStatus } from '@/types/project';

type ProjectCommandFields = {
  title?: string;
  companyName?: string | null;
  artistName?: string | null;
  status?: ProjectStatus;
  kitCategory?: 'full' | 'mini';
  drillShape?: string | null;
  datePurchased?: string | null;
  dateStarted?: string | null;
  dateCompleted?: string | null;
  dateReceived?: string | null;
  width?: number | null;
  height?: number | null;
  rating?: ProjectFormValues['rating'];
  outcome?: ProjectFormValues['outcome'];
  drillCoverage?: ProjectFormValues['drillCoverage'];
  price?: number | null;
  shippingCost?: number | null;
  tax?: number | null;
  totalPaid?: number | null;
  currency?: string | null;
  totalDiamonds?: number | null;
  colorCount?: number | null;
  generalNotes?: string | null;
  sourceUrl?: string | null;
};

export interface CreateProjectInput extends ProjectCommandFields {
  title: string;
  userId: string;
  imageFile?: File | null;
  tagIds?: string[];
}

export interface UpdateProjectInput extends ProjectCommandFields {
  projectId: string;
  expectedRevision?: number;
  tagIds?: string[];
  imageFile?: File | null;
  imageRemoved?: boolean;
  archivePreviousImage?: boolean;
}

export type DateFieldKey = 'datePurchased' | 'dateReceived' | 'dateStarted' | 'dateCompleted';

export interface UpdateProjectDatesSectionInput {
  projectId: string;
  datePurchased?: string | null;
  dateStarted?: string | null;
  dateCompleted?: string | null;
  dateReceived?: string | null;
}

export interface UpdateProjectNotesSectionInput {
  projectId: string;
  notes: string;
}

export interface ChangeProjectStatusInput {
  expectedRevision?: number;
  projectId: string;
  nextStatus: ProjectStatus;
  currentStatus?: ProjectStatus;
}

const normalizeCreateString = (value: string | null | undefined): string | undefined => {
  if (value == null) return undefined;
  const trimmed = value.trim();
  return trimmed === '' ? undefined : trimmed;
};

const normalizeUpdateString = (value: string | null | undefined): string | null | undefined => {
  if (value === undefined) return undefined;
  if (value === null) return null;
  const trimmed = value.trim();
  return trimmed === '' ? null : trimmed;
};

const normalizeCreateNumber = (
  value: string | number | null | undefined
): number | null | undefined => {
  if (value == null || value === '') return undefined;
  const parsed = Number(value);
  return Number.isNaN(parsed) ? null : parsed;
};

const normalizeUpdateNumber = (
  value: string | number | null | undefined
): number | null | undefined => {
  if (value === undefined) return undefined;
  if (value === null || value === '') return null;
  const parsed = Number(value);
  return Number.isNaN(parsed) ? null : parsed;
};

const mapProjectFormFields = (
  formData: ProjectFormValues,
  normalizeString: typeof normalizeUpdateString,
  normalizeNumber: typeof normalizeUpdateNumber
): ProjectCommandFields => ({
  companyName: normalizeString(formData.company),
  artistName: normalizeString(formData.artist),
  status: formData.status,
  kitCategory: formData.kitCategory,
  drillShape: normalizeString(formData.drillShape),
  datePurchased: normalizeString(formData.datePurchased),
  dateStarted: normalizeString(formData.dateStarted),
  dateCompleted: normalizeString(formData.dateCompleted),
  dateReceived: normalizeString(formData.dateReceived),
  width: normalizeNumber(formData.width),
  height: normalizeNumber(formData.height),
  rating: formData.rating,
  outcome: formData.outcome,
  drillCoverage: formData.drillCoverage,
  price: normalizeNumber(formData.price),
  shippingCost: normalizeNumber(formData.shippingCost),
  tax: normalizeNumber(formData.tax),
  totalPaid: normalizeNumber(formData.totalPaid),
  currency: normalizeString(formData.currency),
  totalDiamonds: normalizeNumber(formData.totalDiamonds),
  colorCount: normalizeNumber(formData.colorCount),
  generalNotes: normalizeString(formData.generalNotes),
  sourceUrl: normalizeString(formData.sourceUrl),
});

export const toCreateProjectInput = (
  formData: ProjectFormValues,
  userId: string
): CreateProjectInput => ({
  title: formData.title.trim(),
  userId,
  ...mapProjectFormFields(formData, normalizeCreateString, normalizeCreateNumber),
  imageFile: formData.imageFile ?? null,
  tagIds: formData.tags?.map(tag => tag.id) ?? formData.tagIds ?? [],
});

export const toUpdateProjectInput = (
  projectId: string,
  formData: ProjectFormValues
): UpdateProjectInput => ({
  projectId,
  title: formData.title.trim(),
  ...mapProjectFormFields(formData, normalizeUpdateString, normalizeUpdateNumber),
  imageFile: formData.imageFile,
  imageRemoved: formData.imageRemoved,
  archivePreviousImage: formData.archivePreviousImage,
});
