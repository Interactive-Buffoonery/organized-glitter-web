import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Loader2, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { UseColoringPageMediumSelectionResult } from '@/hooks/coloring/useColoringPageMediumSelection';
import { useMediumPicker } from '@/hooks/coloring/useMediumPicker';
import type { ColoringMediumFormValues, ColoringMediumRecord } from '@/types/coloringMedium';
import { focusWhenRootInteractive } from '@/utils/focusWhenRootInteractive';
import { MediumAddForm } from './MediumAddForm';
import { MediumOption } from './MediumOption';
import { MANAGE_MEDIUMS_PATH, MediumPickerSheet } from './MediumPickerSheet';
import { mediumCopy } from './mediumCopy';

export function MediumPickerInline({
  mediums,
  isLoading,
  selection,
}: {
  mediums: ColoringMediumRecord[];
  isLoading: boolean;
  selection: UseColoringPageMediumSelectionResult;
}) {
  const picker = useMediumPicker(mediums, selection);
  const [isAdding, setIsAdding] = useState(false);
  const [isSheetOpen, setIsSheetOpen] = useState(false);
  const isEmpty = !isLoading && mediums.length === 0;

  const add = async (values: ColoringMediumFormValues) => {
    if (await picker.add(values)) setIsAdding(false);
  };

  return (
    <section aria-label={mediumCopy.title} className="space-y-3">
      <h2 className="text-sm font-semibold">{mediumCopy.title}</h2>
      {isLoading ? (
        <p className="text-muted-foreground flex items-center gap-2 text-sm">
          <Loader2 className="size-4 animate-spin" aria-hidden="true" />
          {mediumCopy.loading}
        </p>
      ) : isEmpty ? (
        <>
          <p className="text-muted-foreground text-sm">{mediumCopy.empty}</p>
          <MediumAddForm
            fields="quick"
            nameRef={focusWhenRootInteractive}
            isSaving={picker.isAdding}
            onSubmit={values => void add(values)}
          />
          <Link to={MANAGE_MEDIUMS_PATH} className="text-link inline-block text-sm font-medium">
            {mediumCopy.manage}
          </Link>
        </>
      ) : (
        <>
          <div className="flex flex-wrap gap-2">
            {picker.suggestions.map(medium => (
              <MediumOption
                key={medium.id}
                medium={medium}
                variant="chip"
                checked={picker.selectedIds.has(medium.id)}
                disabled={picker.isSaving}
                onToggle={picker.toggle}
              />
            ))}
            {!isAdding && (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="min-h-9 rounded-full border border-dashed"
                onClick={() => setIsAdding(true)}
              >
                <Plus className="size-4" aria-hidden="true" />
                {mediumCopy.newMedium}
              </Button>
            )}
          </div>
          {isAdding && (
            <MediumAddForm
              fields="quick"
              nameRef={focusWhenRootInteractive}
              isSaving={picker.isAdding}
              onSubmit={values => void add(values)}
              onCancel={() => setIsAdding(false)}
            />
          )}
          <div className="border-border/60 border-t pt-3">
            <Button
              type="button"
              variant="link"
              className="h-auto p-0"
              onClick={() => setIsSheetOpen(true)}
            >
              {mediumCopy.allMediums(mediums.length)}
            </Button>
          </div>
          <MediumPickerSheet
            picker={picker}
            total={mediums.length}
            open={isSheetOpen}
            onOpenChange={setIsSheetOpen}
          />
        </>
      )}
    </section>
  );
}
