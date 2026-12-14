import { validateImageFile } from './imageUtils';

export const avatarTypes = ['image/jpeg', 'image/png', 'image/webp'];
export const avatarTypesWithHeic = [...avatarTypes, 'image/heic', 'image/heif'];

export function validateAvatarPhoto(file: File, types = avatarTypesWithHeic) {
  if (!types.includes(file.type)) {
    return { isValid: false, error: 'Unsupported avatar format. Choose a JPG, PNG or WebP image.' };
  }
  return validateImageFile(file);
}
