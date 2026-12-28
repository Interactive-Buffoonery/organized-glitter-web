import { useState } from 'react';
import { options, type Layout, type useBookPageView } from './useBookPageView';
import { ViewPicker } from '@/components/shared/CompactLibrary';
import SegmentedControl from '@/components/shared/SegmentedControl';
import { Button } from '@/components/ui/button';
import { Drawer, DrawerContent, DrawerDescription, DrawerTitle } from '@/components/ui/drawer';

export function BookPageView({
  device,
  display,
  choices,
  changeView,
}: ReturnType<typeof useBookPageView>['picker']) {
  const [open, setOpen] = useState(false);
  if (device === 'desktop')
    return (
      <div className="flex items-center gap-3">
        {display.layout === 'grid' && (
          <select
            aria-label="Grid size"
            className="bg-background border-border min-h-11 rounded-md border px-2"
            value={display.columns}
            onChange={event => changeView({ ...display, columns: Number(event.target.value) })}
          >
            {choices.map(size => (
              <option key={size} value={size}>
                {size} across
              </option>
            ))}
          </select>
        )}
        <SegmentedControl<Layout>
          variant="glass"
          ariaLabel="Page view"
          options={[...options]}
          value={display.layout}
          onValueChange={layout => changeView({ ...display, layout })}
          buttonClassName="flex-none"
          className="w-auto"
        />
      </div>
    );
  const tablet = device === 'tablet';
  return (
    <>
      <Button
        type="button"
        variant="outline"
        className="min-h-11 flex-1 px-2 sm:flex-none"
        onClick={() => setOpen(true)}
      >
        View
      </Button>
      <Drawer direction={tablet ? 'right' : 'bottom'} open={open} onOpenChange={setOpen}>
        <DrawerContent
          className={
            tablet
              ? 'inset-y-0 left-auto mt-0 h-dvh w-96 rounded-none pt-[env(safe-area-inset-top)]'
              : 'max-h-[90dvh] overflow-y-auto pb-[env(safe-area-inset-bottom)]'
          }
        >
          <div className="flex items-center justify-between px-4">
            <DrawerTitle>View</DrawerTitle>
            <button
              type="button"
              className="min-h-11 px-2 font-semibold"
              onClick={() => setOpen(false)}
            >
              Done
            </button>
          </div>
          <DrawerDescription className="sr-only">Choose how to display pages</DrawerDescription>
          <ViewPicker<Layout>
            {...display}
            modes={['grid', 'list', 'tens']}
            sizes={choices}
            setDisplay={changeView}
          />
        </DrawerContent>
      </Drawer>
    </>
  );
}
