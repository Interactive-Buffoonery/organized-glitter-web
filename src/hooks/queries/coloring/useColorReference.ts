import { queryKeys } from '@/hooks/queries/queryKeys';
import { useQuery } from '@tanstack/react-query';
import {
  ColorReferencesService,
  type ColorReference,
  type ColorReferenceKind,
} from '@/services/pocketbase/colorReferences.service';
import { queryFreshness } from '@/hooks/queries/shared/queryUtils';

export const colorReferenceKey = (userId: string, pageId: string, kind: ColorReferenceKind) =>
  queryKeys.coloring.colorReferences.detail(userId, pageId, kind);

export function useColorReference(pageId: string, userId: string, kind: ColorReferenceKind) {
  return useQuery({
    queryKey: colorReferenceKey(userId, pageId, kind),
    queryFn: () => ColorReferencesService.get(pageId, userId, kind),
    enabled: Boolean(pageId && userId),
  });
}

export function useColorReferenceImages(
  reference: ColorReference | null | undefined,
  userId: string
) {
  return useQuery({
    queryKey: queryKeys.coloring.colorReferences.images(
      userId,
      reference?.page ?? '',
      reference?.kind ?? 'strip',
      reference?.updated ?? ''
    ),
    queryFn: () => (reference ? ColorReferencesService.urls(reference, userId) : []),
    enabled: Boolean(reference?.photos.length && userId),
    ...queryFreshness('frequent'),
  });
}
