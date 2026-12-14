/** `archive` copies the saved cover into the album when the change is saved. */
export type ImageChange =
  | { type: 'keep' }
  | { type: 'replace'; file: File; archive: boolean }
  | { type: 'remove'; archive: boolean };

export type CropDialogState =
  | { phase: 'closed' }
  | { phase: 'loading'; id: number }
  | { phase: 'open'; file: File; replacement?: boolean };

export type ProjectImageState = {
  change: ImageChange;
  crop: CropDialogState;
  selection: number;
  revision: number;
};

export const initialProjectImageState: ProjectImageState = {
  change: { type: 'keep' },
  crop: { phase: 'closed' },
  selection: 0,
  revision: 0,
};

type ImageEvent =
  | { type: 'select' }
  | { type: 'selected'; id: number; file: File }
  | { type: 'remove'; archive: boolean }
  | { type: 'load-crop' }
  | { type: 'loaded-crop'; id: number; file: File }
  | { type: 'crop-failed'; id: number }
  | { type: 'open-crop'; file: File; replacement?: boolean }
  | { type: 'close-crop' }
  | { type: 'apply'; file: File }
  | { type: 'source-changed'; change: ImageChange };

export function transitionProjectImage(
  state: ProjectImageState,
  event: ImageEvent
): ProjectImageState {
  switch (event.type) {
    case 'select':
      return { ...state, selection: state.selection + 1, revision: state.revision + 1 };
    case 'selected':
      return event.id === state.selection
        ? {
            ...state,
            change: {
              type: 'replace',
              file: event.file,
              archive: state.change.type === 'keep' || state.change.archive,
            },
            crop: { phase: 'open', file: event.file },
          }
        : state;
    case 'remove':
      return {
        change: { type: 'remove', archive: event.archive },
        crop: { phase: 'closed' },
        selection: state.selection + 1,
        revision: state.revision + 1,
      };
    case 'load-crop': {
      const revision = state.revision + 1;
      return { ...state, revision, crop: { phase: 'loading', id: revision } };
    }
    case 'loaded-crop':
      return state.crop.phase === 'loading' && event.id === state.revision
        ? { ...state, crop: { phase: 'open', file: event.file } }
        : state;
    case 'crop-failed':
      return state.crop.phase === 'loading' && event.id === state.revision
        ? { ...state, crop: { phase: 'closed' } }
        : state;
    case 'open-crop':
      return {
        ...state,
        crop: { phase: 'open', file: event.file, replacement: event.replacement },
      };
    case 'close-crop':
      return { ...state, crop: { phase: 'closed' } };
    case 'apply':
      return {
        ...state,
        change: {
          type: 'replace',
          file: event.file,
          archive:
            state.change.type === 'keep'
              ? state.crop.phase === 'open' && !!state.crop.replacement
              : state.change.archive,
        },
        crop: { phase: 'open', file: event.file },
      };
    case 'source-changed':
      return {
        ...state,
        change: event.change,
        revision: state.revision + 1,
        crop: state.crop.phase === 'loading' ? { phase: 'closed' } : state.crop,
      };
  }
}

export function imageChangeFromFields(fields: {
  imageRemoved?: boolean;
  imageFile?: File | null;
  archivePreviousImage?: boolean;
}): ImageChange {
  const archive = Boolean(fields.archivePreviousImage);
  return fields.imageRemoved
    ? { type: 'remove', archive }
    : fields.imageFile
      ? { type: 'replace', file: fields.imageFile, archive }
      : { type: 'keep' };
}

export function imageChangeFields(change: ImageChange) {
  switch (change.type) {
    case 'keep':
      return { imageFile: null, imageRemoved: false, archivePreviousImage: false };
    case 'replace':
      return { imageFile: change.file, imageRemoved: false, archivePreviousImage: change.archive };
    case 'remove':
      return {
        imageFile: null,
        imageUrl: '',
        imageRemoved: true,
        archivePreviousImage: change.archive,
      };
  }
}
