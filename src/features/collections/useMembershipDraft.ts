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
  const [failed, setFailed] = useState<string[]>([]);
  const [discard, setDiscard] = useState(false);
  const mutation = useLibraryCollectionMutation<MembershipChange[]>();

  function toggle(change: MembershipChange, wasPresent: boolean) {
    const next = updateMembershipDraft(changes, change, wasPresent);
    if (next.length <= COLLECTION_EDIT_LIMIT) setChanges(next);
  }

  async function save() {
    if (!changes.length) return;
    try {
      const remaining = await mutation.mutateAsync(() => saveLibraryMembership(user, changes));
      setChanges(remaining);
      setFailed(remaining.map(entry => entry.label));
      if (!remaining.length) onSave();
    } catch {
      setFailed(changes.map(entry => entry.label));
    }
  }

  return { changes, toggle, save, pending: mutation.isPending, failed, discard, setDiscard };
}
