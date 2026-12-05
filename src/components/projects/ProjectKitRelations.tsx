import { useId, useRef, useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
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
  field: KitRelation;
  savedId?: string;
  savedName?: string;
  options: RelationOption[];
  optionsLoading: boolean;
  optionsFailed: boolean;
  isSaving: boolean;
  create: (name: string, website: string) => Promise<RelationOption>;
  select: (option: RelationOption | null) => Promise<unknown>;
}

function KitRelationRow({
  field,
  savedId,
  savedName,
  options,
  optionsLoading,
  optionsFailed,
  isSaving,
  create,
  select,
}: KitRelationRowProps) {
  const inputId = useId();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [website, setWebsite] = useState('');
  const [created, setCreated] = useState<RelationOption | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const isSubmittingRef = useRef(false);
  const label = labels[field];
  const currentValue = savedId || (savedName ? nameOnlySelection : noSelection);
  const missingOption = currentValue !== noSelection && !options.some(o => o.id === currentValue);
  const fallbackLabel = optionsLoading || optionsFailed ? `Saved ${field}` : `Unavailable ${field}`;
  const saving = isSubmitting || isSaving;
  const canSave = !saving && Boolean(name.trim());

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
          value={currentValue}
          onValueChange={value => {
            if (isSaving) return;
            const option = value === noSelection ? null : options.find(item => item.id === value);
            if (option !== undefined) void select(option).catch(() => {});
          }}
        >
          <SelectTrigger aria-label={label} aria-busy={isSaving} className="min-h-11 min-w-0 gap-2">
            <SelectValue />
          </SelectTrigger>
          <SelectContent className="max-w-[var(--radix-select-content-available-width)] animate-none!">
            <SelectItem value={noSelection} disabled={isSaving}>
              No {field}
            </SelectItem>
            {missingOption && (
              <SelectItem value={currentValue} disabled>
                {savedName || fallbackLabel}
              </SelectItem>
            )}
            {options.map(option => (
              <SelectItem key={option.id} value={option.id} disabled={isSaving}>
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
            if (isSubmitting) return;
            if (next) {
              setName('');
              setWebsite('');
              setCreated(null);
            }
            setOpen(next);
          }}
        >
          <DialogTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              className="text-primary min-h-11 min-w-11 px-1.5"
              aria-label={`Add ${field}`}
              disabled={isSaving && !open}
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
                <Button
                  type="button"
                  variant="ghost"
                  className="min-h-11"
                  onClick={() => setOpen(false)}
                  disabled={isSubmitting}
                >
                  Cancel
                </Button>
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
  const update = useProjectFieldUpdateMutation<{
    projectId: string;
    field: KitRelation;
    option: RelationOption | null;
  }>({
    label: 'kit details',
    buildFormData: async ({ field, option }) => {
      const data = new FormData();
      data.set(field, option?.id ?? '');
      return data;
    },
    serverPatch: (data, { field, option }) => ({
      [`${field}Id`]: data[`${field}Id`] || undefined,
      [field]: option && data[`${field}Id`] === option.id ? option.name : undefined,
    }),
  });

  return (
    <>
      <KitRelationRow
        field="company"
        savedId={project.companyId}
        savedName={project.company}
        options={companies}
        optionsLoading={isLoading.companies}
        optionsFailed={Boolean(error?.companies)}
        isSaving={update.isPending}
        create={(name, website) =>
          createCompany.mutateAsync({ name, website_url: website || undefined })
        }
        select={option => update.mutateAsync({ projectId: project.id, field: 'company', option })}
      />
      <KitRelationRow
        field="artist"
        savedId={project.artistId}
        savedName={project.artist}
        options={artists}
        optionsLoading={isLoading.artists}
        optionsFailed={Boolean(error?.artists)}
        isSaving={update.isPending}
        create={name => createArtist.mutateAsync({ name })}
        select={option => update.mutateAsync({ projectId: project.id, field: 'artist', option })}
      />
    </>
  );
}
