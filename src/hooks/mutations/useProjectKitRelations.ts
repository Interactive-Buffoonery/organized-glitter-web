import { useRef, useState } from 'react';
import { useCreateArtist } from '@/hooks/mutations/useArtistMutations';
import { useCreateCompany } from '@/hooks/mutations/useCompanyMutations';
import { useProjectFieldUpdateMutation } from '@/hooks/mutations/useProjectFieldUpdateMutation';
import { captureSessionIdentity, isCurrentSessionIdentity } from '@/services/auth/sessionIdentity';

export type KitRelation = 'company' | 'artist';
export type KitRelationOption = { id: string; name: string };

function useKitRelationEditor(
  projectId: string,
  field: KitRelation,
  create: (name: string, website: string) => Promise<KitRelationOption>
) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [website, setWebsite] = useState('');
  const [created, setCreated] = useState<KitRelationOption | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const isSubmittingRef = useRef(false);
  const update = useProjectFieldUpdateMutation<{
    projectId: string;
    option: KitRelationOption | null;
  }>({
    label: 'kit details',
    scope: { id: `kit-relations:${projectId}` },
    buildFormData: async ({ option }) => {
      const data = new FormData();
      data.set(field, option?.id ?? '');
      return data;
    },
    serverPatch: (data, { option }) => ({
      [`${field}Id`]: data[`${field}Id`] || undefined,
      [field]: option && data[`${field}Id`] === option.id ? option.name : undefined,
    }),
  });
  const saving = isSubmitting || update.isPending;
  const canSave = !saving && Boolean(name.trim());

  const resetDraft = () => {
    setName('');
    setWebsite('');
    setCreated(null);
  };

  const attach = async (option: KitRelationOption | null) => {
    await update.mutateAsync({ projectId, option });
    resetDraft();
  };

  const choose = (option: KitRelationOption | null) => {
    if (saving || isSubmittingRef.current) return;
    void attach(option).catch(() => {});
  };

  const save = async () => {
    if (!canSave || isSubmittingRef.current) return;

    const session = captureSessionIdentity();
    isSubmittingRef.current = true;
    setIsSubmitting(true);
    try {
      const option = created ?? (await create(name.trim(), website.trim()));
      if (!isCurrentSessionIdentity(session)) return;
      setCreated(option);
      await attach(option);
      setOpen(false);
    } catch {
      // The create and attach mutations report their own errors.
    } finally {
      isSubmittingRef.current = false;
      setIsSubmitting(false);
    }
  };

  const onOpenChange = (next: boolean) => {
    if (next && (saving || isSubmittingRef.current)) return;
    if (!next && !isSubmitting && !isSubmittingRef.current) resetDraft();
    setOpen(next);
  };

  return {
    open,
    onOpenChange,
    name,
    setName,
    website,
    setWebsite,
    created,
    saving,
    canSave,
    isSubmitting,
    choose,
    save,
  };
}

export type KitRelationEditor = ReturnType<typeof useKitRelationEditor>;
export type KitRelationEditors = Record<KitRelation, KitRelationEditor>;

// Keep these editors in the project detail view as its responsive rows remount.
export function useProjectKitRelations(projectId: string): KitRelationEditors {
  const createCompany = useCreateCompany({ notifyOnSuccess: false });
  const createArtist = useCreateArtist({ notifyOnSuccess: false });

  return {
    company: useKitRelationEditor(projectId, 'company', (name, website) =>
      createCompany.mutateAsync({ name, website_url: website || undefined })
    ),
    artist: useKitRelationEditor(projectId, 'artist', name => createArtist.mutateAsync({ name })),
  };
}
