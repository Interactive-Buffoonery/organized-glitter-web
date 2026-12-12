import { pb } from '@/lib/pocketbase';

export type ProgressPhotoSelection = {
  noteId: string;
  filename: string;
  expectedPhoto: string;
};

export async function copyProgressPhoto(
  kind: 'kit' | 'page',
  id: string,
  body: ProgressPhotoSelection
) {
  await pb.send(`/api/detail/${kind}/${encodeURIComponent(id)}/progress-photo`, {
    method: 'POST',
    body,
    requestKey: null,
  });
}
