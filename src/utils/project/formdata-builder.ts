import type { ProjectUpdateData } from '@/types/file-upload';
import { IMAGE_MAX_FILE_SIZE_BYTES, IMAGE_MIME_TYPES } from '@/utils/image/imagePolicy';
import { createLogger } from '@/utils/logger';

const logger = createLogger('FormDataBuilder');

/**
 * Image field handling:
 * - `imageFile` present → upload the new file (PocketBase auto-deletes the old one)
 * - `imageRemoved` true with no `imageFile` → write empty string to detach the
 *   existing file so PocketBase reclaims its storage
 * - neither → omit the `image` field, leaving the existing image untouched
 */
export function buildFormDataForUpdate(
  data: ProjectUpdateData,
  imageFile?: File,
  imageRemoved?: boolean
): FormData {
  const formData = new FormData();

  Object.entries(data).forEach(([key, value]) => {
    if (key === 'image') return; // Skip image field, handle separately

    if (value !== undefined && value !== null && value !== '') {
      if (typeof value === 'boolean') {
        formData.append(key, value.toString());
      } else if (typeof value === 'number') {
        formData.append(key, value.toString());
      } else if (typeof value === 'string') {
        formData.append(key, value);
      } else {
        formData.append(key, JSON.stringify(value));
      }
    }
  });

  if (imageFile) {
    formData.append('image', imageFile);
  } else if (imageRemoved) {
    formData.append('image', '');
  }

  return formData;
}

export function validateFormDataForUpdate(
  formData: FormData,
  requiredFields: string[] = []
): { isValid: boolean; errors: string[] } {
  const errors: string[] = [];

  for (const field of requiredFields) {
    if (!formData.has(field)) {
      errors.push(`Required field '${field}' is missing`);
    }
  }

  const imageFile = formData.get('image');
  if (imageFile && imageFile instanceof File) {
    if (imageFile.size > IMAGE_MAX_FILE_SIZE_BYTES) {
      errors.push(`Image file size cannot exceed ${IMAGE_MAX_FILE_SIZE_BYTES / (1024 * 1024)}MB`);
    }

    if (!(IMAGE_MIME_TYPES as readonly string[]).includes(imageFile.type)) {
      errors.push(
        `Invalid file type: ${imageFile.type}. Allowed types: ${IMAGE_MIME_TYPES.join(', ')}`
      );
    }
  }

  return {
    isValid: errors.length === 0,
    errors,
  };
}

export function logFormData(formData: FormData, label: string = 'FormData'): void {
  if (import.meta.env.DEV) {
    logger.debug(`[Debug] ${label} - FormData contents:`);
    for (const [key, value] of formData.entries()) {
      if (value instanceof File) {
        logger.debug(
          `${key}: [File: ${value.name}, size: ${value.size} bytes, type: ${value.type}]`
        );
      } else {
        logger.debug(`${key}: ${value}`);
      }
    }
  }
}
