import { useState } from 'react';
import { useLibraryCollectionMutation } from '@/hooks/mutations/useLibraryCollectionMutation';
import { saveLibraryMembership } from '@/services/pocketbase/libraryCollections.service';
import {
  COLLECTION_EDIT_LIMIT,
  updateMembershipDraft,
  type MembershipChange,
} from './libraryCollectionModel';

export function useMembershipDraft(user: string, onSave: () => void) {
  const [changes, setChanges] = useState<MembershipChange[]>([]);
  const [failed, setFailed] = useState<MembershipChange[]>([]);
  const [partialSave, setPartialSave] = useState(false);
  const [discard, setDiscard] = useState(false);
  const mutation = useLibraryCollectionMutation<MembershipChange[]>();

  function toggle(change: MembershipChange, wasPresent: boolean) {
    const next = updateMembershipDraft(changes, change, wasPresent);
    if (next.length <= COLLECTION_EDIT_LIMIT) setChanges(next);
  }

  function setAdditions(parent: string, additions: MembershipChange[]) {
    setChanges(current => [...current.filter(entry => entry.parent !== parent), ...additions]);
  }

  async function save() {
    if (!changes.length) return;
    try {
      const remaining = await mutation.mutateAsync(async () => {
        const failedChanges: MembershipChange[] = [];
        for (let index = 0; index < changes.length; index += COLLECTION_EDIT_LIMIT) {
          const batch = changes.slice(index, index + COLLECTION_EDIT_LIMIT);
          try {
            failedChanges.push(...(await saveLibraryMembership(user, batch)));
          } catch {
            failedChanges.push(...changes.slice(index));
            break;
          }
        }
        return failedChanges;
      });
      setChanges(remaining);
      setPartialSave(remaining.length > 0 && remaining.length < changes.length);
      setFailed(remaining);
      if (!remaining.length) onSave();
    } catch {
      setPartialSave(false);
      setFailed(changes);
    }
  }

  return {
    changes,
    toggle,
    setAdditions,
    save,
    pending: mutation.isPending,
    failed: failed.filter(entry => changes.includes(entry)).map(entry => entry.label),
    partialSave,
    discard,
    setDiscard,
  };
}
