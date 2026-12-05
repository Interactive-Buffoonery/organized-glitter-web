import { useId, useRef, useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useCreateArtist } from '@/hooks/mutations/useArtistMutations';
import { useCreateCompany } from '@/hooks/mutations/useCompanyMutations';
import { useProjectFieldUpdateMutation } from '@/hooks/mutations/useProjectFieldUpdateMutation';
import { useMetadata } from '@/contexts/MetadataContext';
import { captureSessionIdentity, isCurrentSessionIdentity } from '@/services/auth/sessionIdentity';
import type { ProjectType } from '@/types/project';

type KitRelation = 'company' | 'artist';
type RelationOption = { id: string; name: string };
const labels = { company: 'Company', artist: 'Artist' };
const noSelection = '__none__';
const nameOnlySelection = '__current__';

interface KitRelationRowProps {
  projectId: string;
  field: KitRelation;
  savedId?: string;
  savedName?: string;
  options: RelationOption[];
  optionsLoading: boolean;
  optionsFailed: boolean;
  create: (name: string, website: string) => Promise<RelationOption>;
}

function KitRelationRow({
  projectId,
  field,
  savedId,
  savedName,
  options,
  optionsLoading,
  optionsFailed,
  create,
}: KitRelationRowProps) {
  const inputId = useId();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [website, setWebsite] = useState('');
  const [created, setCreated] = useState<RelationOption | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const isSubmittingRef = useRef(false);
  const update = useProjectFieldUpdateMutation<{
    projectId: string;
    option: RelationOption | null;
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
  const select = (option: RelationOption | null) => update.mutateAsync({ projectId, option });
  const label = labels[field];
  const currentValue = savedId || (savedName ? nameOnlySelection : noSelection);
  const missingOption = currentValue !== noSelection && !options.some(o => o.id === currentValue);
  const fallbackLabel = optionsLoading || optionsFailed ? `Saved ${field}` : `Unavailable ${field}`;
  const saving = isSubmitting || update.isPending;
  const canSave = !saving && Boolean(name.trim());

  const resetDraft = () => {
    setName('');
    setWebsite('');
    setCreated(null);
  };

  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!canSave || isSubmittingRef.current) return;

    const session = captureSessionIdentity();
    isSubmittingRef.current = true;
    setIsSubmitting(true);
    try {
      const option = created ?? (await create(name.trim(), website.trim()));
      if (!isCurrentSessionIdentity(session)) return;
      setCreated(option);
      await select(option);
      resetDraft();
      setOpen(false);
    } catch {
      // The create and attach mutations report their own errors.
    } finally {
      isSubmittingRef.current = false;
      setIsSubmitting(false);
    }
  };

  return (
    <div className="border-border/40 flex min-h-11 items-center justify-between gap-3 border-b py-0.5">
      <dt className="text-muted-foreground shrink-0">{label}</dt>
      <dd className="flex w-full max-w-54 min-w-0 items-center gap-1.5">
        <Select
          disabled={saving}
          value={currentValue}
          onValueChange={value => {
            if (saving || isSubmittingRef.current) return;
            const option = value === noSelection ? null : options.find(item => item.id === value);
            if (option !== undefined) void select(option).catch(() => {});
          }}
        >
          <SelectTrigger aria-label={label} aria-busy={saving} className="min-h-11 min-w-0 gap-2">
            <SelectValue />
          </SelectTrigger>
          <SelectContent className="max-w-[var(--radix-select-content-available-width)] animate-none!">
            <SelectItem value={noSelection}>No {field}</SelectItem>
            {missingOption && (
              <SelectItem value={currentValue} disabled>
                {savedName || fallbackLabel}
              </SelectItem>
            )}
            {options.map(option => (
              <SelectItem key={option.id} value={option.id}>
                {option.name}
              </SelectItem>
            ))}
            {optionsFailed && (
              <SelectItem value="__unavailable__" disabled>
                Could not load {field === 'company' ? 'companies' : 'artists'}
              </SelectItem>
            )}
          </SelectContent>
        </Select>
        <Dialog
          open={open}
          onOpenChange={next => {
            if (next && (saving || isSubmittingRef.current)) return;
            if (!next && !isSubmitting && !isSubmittingRef.current) resetDraft();
            setOpen(next);
          }}
        >
          <DialogTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              className="text-primary min-h-11 min-w-11 px-1.5 aria-disabled:opacity-50"
              aria-label={`Add ${field}`}
              aria-disabled={saving}
            >
              Add
            </Button>
          </DialogTrigger>
          <DialogContent layout="keyboard-safe" showCloseButton={!isSubmitting}>
            <DialogTitle>Add {field}</DialogTitle>
            <DialogDescription className="sr-only">
              Add a new {field} to your list and select it for this kit.
            </DialogDescription>
            <form onSubmit={save} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor={inputId}>Name</Label>
                <Input
                  id={inputId}
                  value={name}
                  onChange={event => setName(event.target.value)}
                  required
                  readOnly={isSubmitting || !!created}
                  className="min-h-11"
                />
              </div>
              {field === 'company' && (
                <div className="space-y-2">
                  <Label htmlFor={`${inputId}-website`}>Website URL</Label>
                  <Input
                    id={`${inputId}-website`}
                    type="url"
                    value={website}
                    onChange={event => setWebsite(event.target.value)}
                    readOnly={isSubmitting || !!created}
                    className="min-h-11"
                  />
                </div>
              )}
              {created && !isSubmitting && (
                <p role="alert" className="text-destructive-text text-sm">
                  {created.name} was added to your list. Try saving again to attach it to this kit.
                </p>
              )}
              <DialogFooter>
                <DialogClose asChild>
                  <Button type="button" variant="ghost" className="min-h-11">
                    {isSubmitting ? 'Close' : 'Cancel'}
                  </Button>
                </DialogClose>
                <Button type="submit" className="min-h-11" disabled={!canSave}>
                  {saving ? 'Saving...' : 'Save'}
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      </dd>
    </div>
  );
}

export function ProjectKitRelations({ project }: { project: ProjectType }) {
  const { companies, artists, isLoading, error } = useMetadata();
  const createCompany = useCreateCompany({ notifyOnSuccess: false });
  const createArtist = useCreateArtist({ notifyOnSuccess: false });

  return (
    <>
      <KitRelationRow
        projectId={project.id}
        field="company"
        savedId={project.companyId}
        savedName={project.company}
        options={companies}
        optionsLoading={isLoading.companies}
        optionsFailed={Boolean(error?.companies)}
        create={(name, website) =>
          createCompany.mutateAsync({ name, website_url: website || undefined })
        }
      />
      <KitRelationRow
        projectId={project.id}
        field="artist"
        savedId={project.artistId}
        savedName={project.artist}
        options={artists}
        optionsLoading={isLoading.artists}
        optionsFailed={Boolean(error?.artists)}
        create={name => createArtist.mutateAsync({ name })}
      />
    </>
  );
}
