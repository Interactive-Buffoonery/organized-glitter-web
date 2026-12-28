import { useEffect, useRef, useState } from 'react';
import { Check } from 'lucide-react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '@/hooks/queries/queryKeys';
import { notify } from '@/lib/notifications';
import { PALETTES, resolvePalette, type Palette } from '@/lib/theme';
import { UsersService } from '@/services/pocketbase/users.service';
import type { UserDTO } from '@/services/types';
import { cn } from '@/lib/utils';

export function PalettePreferences({
  userId,
  current,
  focusKey,
}: {
  userId: string;
  current?: Palette;
  focusKey?: string;
}) {
  const checked = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!focusKey) return;
    checked.current?.focus({ preventScroll: true });
    checked.current?.scrollIntoView({ block: 'center' });
  }, [focusKey]);

  const [pending, setPending] = useState<Palette>();
  const client = useQueryClient();
  const key = queryKeys.user.profile(userId);
  const update = useMutation({
    meta: { label: 'web_palette_update' },
    mutationFn: (palette: Palette) => UsersService.update(userId, { web_theme_palette: palette }),
    onSuccess: async saved => {
      await client.cancelQueries({ queryKey: key });
      client.setQueryData<UserDTO>(
        key,
        profile => profile && { ...profile, palette: saved.palette }
      );
    },
    onSettled: () => setPending(undefined),
    onError: () =>
      notify({
        kind: 'error',
        title: 'Could not save your color palette',
        description: 'Please try again.',
      }),
  });

  const selected = pending ?? resolvePalette(current);
  return (
    <fieldset aria-busy={!!pending} className="min-w-0">
      <legend className="mb-3 text-sm font-semibold">Color palette</legend>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-5">
        {PALETTES.map(({ value, label }) => (
          <label
            key={value}
            className={cn(
              'relative flex cursor-pointer flex-col items-center gap-1 rounded-xl border-2 p-1 text-center text-sm font-medium',
              selected === value ? 'border-primary' : 'border-transparent'
            )}
          >
            <input
              className="peer absolute inset-0 z-10 h-full w-full cursor-pointer opacity-0"
              ref={selected === value ? checked : undefined}
              type="radio"
              name="palette"
              value={value}
              checked={selected === value}
              onChange={() => {
                if (pending) return;
                setPending(value);
                update.mutate(value);
              }}
            />
            <span
              aria-hidden="true"
              className="peer-focus-visible:ring-ring pointer-events-none absolute -inset-0.5 rounded-xl peer-focus-visible:ring-2"
            />
            <span
              aria-hidden="true"
              data-sample={value}
              className="palette-sample h-16 w-full rounded-lg"
            />
            {selected === value && (
              <span
                aria-hidden="true"
                className="bg-foreground text-background absolute top-2 right-2 rounded-full p-1"
              >
                <Check className="size-3.5" />
              </span>
            )}
            {label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
