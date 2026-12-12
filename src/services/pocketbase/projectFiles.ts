import { resolveFileUrl } from '@/lib/pocketbase';
import { PrivateFilesService } from '@/services/pocketbase/privateFiles.service';

/** Download one of a project's protected files so it can be re-uploaded. */
export async function fetchProjectFile(projectId: string, filename: string): Promise<File> {
  const url = new URL(resolveFileUrl('projects', projectId, filename));
  url.searchParams.set('token', await PrivateFilesService.getToken());
  const response = await fetch(url.toString());
  if (!response.ok) {
    throw new Error('Could not copy the current cover photo. Please try again.');
  }
  const blob = await response.blob();
  return new File([blob], filename, { type: blob.type || 'image/jpeg' });
}
