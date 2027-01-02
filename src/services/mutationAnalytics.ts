import { AlbumFullError } from '@/features/project-cover-album/coverAlbumCommands';
import type { CoverAlbumCommand } from '@/features/project-cover-album/coverAlbumCommands';
import type { SessionWrite } from '@/services/pocketbase/kitTime.service';

const kitTimeOperations = {
  create: 'add',
  update: 'edit',
  delete: 'delete',
} as const satisfies Record<SessionWrite['action'], string>;

const albumOperations = {
  'add-photo': 'add_photo',
  'delete-photo': 'delete_photo',
  'replace-cover': 'replace_cover',
  'remove-cover': 'remove_cover',
  'set-cover': 'set_cover',
} as const satisfies Record<CoverAlbumCommand['type'], string>;

// Mutation variables contain files, notes and record IDs. Only return fixed values.
export function mutationDetails(label: string, variables: unknown, meta?: Record<string, unknown>) {
  if (!variables || typeof variables !== 'object') return;
  if (label === 'kit_time' && 'write' in variables) {
    const write = variables.write;
    if (write && typeof write === 'object' && 'action' in write) {
      const action = write.action;
      if (typeof action === 'string' && Object.hasOwn(kitTimeOperations, action)) {
        return { operation: kitTimeOperations[action as keyof typeof kitTimeOperations] };
      }
    }
  }
  if (label === 'project_cover_album' && 'type' in variables) {
    const type = variables.type;
    if (typeof type === 'string' && Object.hasOwn(albumOperations, type)) {
      return { operation: albumOperations[type as keyof typeof albumOperations] };
    }
  }
  if (label === 'color_reference_save' && 'action' in variables) {
    const action = variables.action;
    const kind = meta?.kind;
    if (
      (kind === 'swatch' || kind === 'strip') &&
      (action === 'notes' || action === 'photos' || action === 'remove')
    ) {
      return { operation: action, reference_kind: kind };
    }
  }
  if (label === 'coloring_page_update' && 'command' in variables) {
    const command = variables.command;
    const surface = meta?.surface;
    if (
      command &&
      typeof command === 'object' &&
      'type' in command &&
      command.type === 'set-status' &&
      (surface === 'coloring_page_detail' || surface === 'coloring_book_detail')
    ) {
      return {
        operation:
          'undoOf' in command && command.undoOf !== undefined ? 'undo_status' : 'set_status',
        surface,
      };
    }
  }
}

export function mutationFailureReason(
  operation: string | undefined,
  error: unknown,
  status?: number
) {
  if (error instanceof AlbumFullError) return 'album_full';
  if (status === 409 && operation === 'undo_status') return 'stale_undo';
  if (status === 409 && operation === 'notes') return 'note_conflict';
}
