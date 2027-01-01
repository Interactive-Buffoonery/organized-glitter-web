import { useLayoutEffect, useRef, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { Command, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { Input } from '@/components/ui/input';
import { normalize, type dmc } from './chart';

type Swatch = (typeof dmc)[number];

function Sample({ color }: { color: Swatch }) {
  return (
    <span
      aria-hidden
      className="size-5 shrink-0 rounded-full border"
      style={{ backgroundColor: color.hex }}
    />
  );
}

export function ColorPicker({
  palette,
  color,
  onPick,
}: {
  palette: Map<string, Swatch>;
  color?: Swatch;
  onPick: (key: string) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [editing, setEditing] = useState(false);
  const [query, setQuery] = useState('');
  const [focused, setFocused] = useState(false);
  const restore = useRef(false);
  useLayoutEffect(() => {
    input.current?.setCustomValidity(color ? '' : 'Choose a color from the list.');
    if (editing) input.current?.focus();
  }, [editing, color]);
  const term = normalize(query);
  const open = focused && !!term;
  const matches = open
    ? [...palette]
        .filter(([, item]) =>
          normalize([item.catalog, item.code, item.name].join(' ')).includes(term)
        )
        .sort(
          ([, a], [, b]) => Number(normalize(b.code) === term) - Number(normalize(a.code) === term)
        )
    : [];

  function close(returnFocus: boolean) {
    restore.current = returnFocus;
    setEditing(false);
    setQuery('');
    setFocused(false);
  }

  return (
    <div className="min-w-0">
      <span>Color</span>
      {color && !editing ? (
        <button
          type="button"
          ref={node => {
            if (node && restore.current) {
              restore.current = false;
              node.focus();
            }
          }}
          aria-label={['Color', color.catalog + ' ' + color.code, color.name]
            .filter(Boolean)
            .join(', ')}
          onClick={() => {
            setEditing(true);
          }}
          className="border-input bg-background focus-visible:ring-ring flex min-h-11 w-full items-center gap-2 rounded-lg border px-2 text-left text-base font-normal focus-visible:ring-2"
        >
          <Sample color={color} />
          <span className="grow wrap-anywhere">
            {color.catalog} {color.code}
            {color.name && ', ' + color.name}
          </span>
          <ChevronDown aria-hidden className="size-4 shrink-0" />
        </button>
      ) : (
        <Command
          label="Color"
          shouldFilter={false}
          className="border-input focus-within:border-primary focus-within:ring-primary relative h-auto overflow-visible rounded-lg border bg-transparent text-inherit focus-within:ring-1 [&_[data-cmdk-input-wrapper]]:border-0"
          onKeyDownCapture={e => {
            if (e.key === 'Escape') {
              e.preventDefault();
              e.stopPropagation();
              if (color) close(true);
              else setQuery('');
            }
          }}
        >
          <CommandInput
            aria-label="Color"
            asChild
            data-color-search={color || query ? '' : undefined}
            placeholder="DMC number or color name"
            className="text-base"
            ref={input}
            autoComplete="off"
            value={query}
            onValueChange={setQuery}
            onFocus={() => setFocused(true)}
            onBlur={() => {
              if (color) close(false);
              else setFocused(false);
            }}
          >
            <Input
              required={!color}
              aria-expanded={open}
              className="border-0 px-0 shadow-none focus-visible:ring-0 md:text-base dark:bg-transparent"
            />
          </CommandInput>
          <CommandList
            hidden={!open}
            className="bg-popover text-popover-foreground absolute inset-x-0 top-full z-10 mt-1 max-h-72 divide-y rounded-lg border shadow-lg"
            onMouseDown={e => e.preventDefault()}
          >
            {open && !matches.length && (
              <p role="status" className="p-3">
                No matching colors.
              </p>
            )}
            {matches.map(([key, item]) => (
              <CommandItem
                key={key}
                aria-label={[item.catalog, item.code, item.name].join(' ').trim()}
                value={key}
                onSelect={() => {
                  onPick(key);
                  close(true);
                }}
                className="min-h-14 gap-3 rounded-none border-b px-3 last:border-0"
              >
                <Sample color={item} />
                <span className="min-w-0 wrap-anywhere">
                  <strong>
                    {item.catalog} {item.code}
                  </strong>
                  <span className="block">{item.name}</span>
                </span>
              </CommandItem>
            ))}
          </CommandList>
        </Command>
      )}
    </div>
  );
}
