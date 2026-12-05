import { useId } from 'react';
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
import type {
  KitRelation,
  KitRelationEditor,
  KitRelationEditors,
  KitRelationOption,
} from '@/hooks/mutations/useProjectKitRelations';
import { useMetadata } from '@/contexts/MetadataContext';
import type { ProjectType } from '@/types/project';

const labels = { company: 'Company', artist: 'Artist' };
const noSelection = '__none__';
const nameOnlySelection = '__current__';

interface KitRelationRowProps {
  field: KitRelation;
  editor: KitRelationEditor;
  savedId?: string;
  savedName?: string;
  options: KitRelationOption[];
  optionsLoading: boolean;
  optionsFailed: boolean;
}

function KitRelationRow({
  field,
  editor,
  savedId,
  savedName,
  options,
  optionsLoading,
  optionsFailed,
}: KitRelationRowProps) {
  const inputId = useId();
  const {
    open,
    onOpenChange,
    name,
    setName,
    website,
    setWebsite,
    created,
    isSubmitting,
    saving,
    canSave,
    choose,
    save,
  } = editor;
  const label = labels[field];
  const currentValue = savedId || (savedName ? nameOnlySelection : noSelection);
  const missingOption = currentValue !== noSelection && !options.some(o => o.id === currentValue);
  const fallbackLabel = optionsLoading || optionsFailed ? `Saved ${field}` : `Unavailable ${field}`;
  return (
    <div className="border-border/40 flex min-h-11 items-center justify-between gap-3 border-b py-0.5">
      <dt className="text-muted-foreground shrink-0">{label}</dt>
      <dd className="flex w-full max-w-54 min-w-0 items-center gap-1.5">
        <Select
          disabled={saving}
          value={currentValue}
          onValueChange={value => {
            const option = value === noSelection ? null : options.find(item => item.id === value);
            if (option !== undefined) choose(option);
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
        <Dialog open={open} onOpenChange={onOpenChange}>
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
            <form
              onSubmit={event => {
                event.preventDefault();
                void save();
              }}
              className="space-y-4"
            >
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

export function ProjectKitRelations({
  project,
  editors,
}: {
  project: ProjectType;
  editors: KitRelationEditors;
}) {
  const { companies, artists, isLoading, error } = useMetadata();

  return (
    <>
      <KitRelationRow
        field="company"
        editor={editors.company}
        savedId={project.companyId}
        savedName={project.company}
        options={companies}
        optionsLoading={isLoading.companies}
        optionsFailed={Boolean(error?.companies)}
      />
      <KitRelationRow
        field="artist"
        editor={editors.artist}
        savedId={project.artistId}
        savedName={project.artist}
        options={artists}
        optionsLoading={isLoading.artists}
        optionsFailed={Boolean(error?.artists)}
      />
    </>
  );
}
