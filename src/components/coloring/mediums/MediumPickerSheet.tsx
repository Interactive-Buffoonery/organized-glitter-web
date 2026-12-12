import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus, Search, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Drawer, DrawerContent, DrawerDescription, DrawerTitle } from '@/components/ui/drawer';
import { Input } from '@/components/ui/input';
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet';
import type { MediumPicker } from '@/hooks/coloring/useMediumPicker';
import { useMobileDevice } from '@/hooks/use-mobile';
import { useKeyboardSafeViewportStyle } from '@/hooks/useKeyboardSafeViewportStyle';
import { MediumAddForm } from './MediumAddForm';
import { MediumOption } from './MediumOption';
import { MEDIUM_TYPE_LABELS, mediumCopy } from './mediumCopy';

export const MANAGE_MEDIUMS_PATH = '/options/coloring-mediums';

/** The full list: right sheet on desktop, bottom drawer on phones. */
export function MediumPickerSheet({
  picker,
  total,
  open,
  onOpenChange,
}: {
  picker: MediumPicker;
  total: number;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { isPhone } = useMobileDevice();
  const drawerStyle = useKeyboardSafeViewportStyle(isPhone && open);
  const [addName, setAddName] = useState<string | null>(null);
  const typed = picker.search.trim();
  const isNoMatch = typed.length > 0 && !picker.hasMatches;
  const formName = addName ?? (isNoMatch ? typed : null);

  const add = async (values: Parameters<MediumPicker['add']>[0]) => {
    if (await picker.add(values)) setAddName(null);
  };

  const title = mediumCopy.title;
  const description = mediumCopy.countOnThisPage(picker.selectedIds.size);
  const body = (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <div className="relative">
        <Search
          className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2"
          aria-hidden="true"
        />
        <Input
          type="search"
          aria-label={mediumCopy.searchLabel}
          placeholder={mediumCopy.searchPlaceholder(total)}
          value={picker.search}
          onChange={event => {
            setAddName(null);
            picker.setSearch(event.target.value);
          }}
          className="pl-9"
        />
      </div>
      {formName !== null ? (
        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto pb-1">
          {isNoMatch && <p className="text-muted-foreground text-sm">{mediumCopy.noMatch}</p>}
          <MediumAddForm
            key={formName}
            fields="full"
            initialValues={{ name: formName }}
            isSaving={picker.isAdding}
            onSubmit={values => void add(values)}
            onCancel={() => {
              setAddName(null);
              picker.setSearch('');
            }}
          />
        </div>
      ) : (
        <>
          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto">
            {picker.sections.map(section => (
              <section key={section.id} aria-label={sectionTitle(section.id)}>
                <h3 className="text-muted-foreground text-xs font-medium">
                  {sectionTitle(section.id)}
                  {section.id !== 'selected' && ` · ${section.items.length}`}
                </h3>
                {section.items.map(medium => (
                  <MediumOption
                    key={medium.id}
                    medium={medium}
                    variant="row"
                    checked={picker.selectedIds.has(medium.id)}
                    disabled={picker.isSaving}
                    onToggle={picker.toggle}
                  />
                ))}
              </section>
            ))}
          </div>
          <div className="border-border/60 flex items-center justify-between gap-3 border-t pt-3">
            <Button
              type="button"
              variant="outline"
              className="min-w-0"
              onClick={() => setAddName(typed && !picker.hasExactMatch ? typed : '')}
            >
              <Plus className="size-4" aria-hidden="true" />
              <span className="truncate">
                {typed && !picker.hasExactMatch ? mediumCopy.addNamed(typed) : mediumCopy.newMedium}
              </span>
            </Button>
            <Link
              to={MANAGE_MEDIUMS_PATH}
              className="text-link min-w-0 text-right text-sm font-medium"
            >
              {mediumCopy.manage}
            </Link>
          </div>
        </>
      )}
    </div>
  );

  if (isPhone) {
    return (
      <Drawer
        open={open}
        onOpenChange={onOpenChange}
        shouldScaleBackground={false}
        repositionInputs={false}
      >
        <DrawerContent className="h-[92dvh]" style={drawerStyle}>
          <div className="flex items-start justify-between gap-3 px-4 pt-3">
            <div>
              <DrawerTitle>{title}</DrawerTitle>
              <DrawerDescription className="sr-only">{description}</DrawerDescription>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label={mediumCopy.close}
              onClick={() => onOpenChange(false)}
            >
              <X className="size-4" aria-hidden="true" />
            </Button>
          </div>
          <div className="flex min-h-0 flex-1 flex-col px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))]">
            {body}
          </div>
        </DrawerContent>
      </Drawer>
    );
  }
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="flex w-full flex-col gap-3 sm:max-w-md">
        <div className="pr-10">
          <SheetTitle>{title}</SheetTitle>
          <SheetDescription className="sr-only">{description}</SheetDescription>
        </div>
        {body}
      </SheetContent>
    </Sheet>
  );
}

const sectionTitle = (id: MediumPicker['sections'][number]['id']) =>
  id === 'selected' ? mediumCopy.onThisPage : MEDIUM_TYPE_LABELS[id];
