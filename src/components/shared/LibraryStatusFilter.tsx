import { ChevronDown } from 'lucide-react';
import { useId, type CSSProperties } from 'react';
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  getVisibleStatusOptions,
  type StatusFilterProps,
  type StatusOption,
} from './statusOptions';
import { StatusChips } from './StatusChips';

const triggerClassName =
  'ml-auto flex h-11 w-fit max-w-full items-center justify-end gap-1 rounded-md border-0 bg-transparent px-1 text-sm font-semibold shadow-none max-[360px]:gap-0.5 max-[360px]:px-0 max-[360px]:text-xs';
const optionClassName =
  'min-h-11 data-[state=checked]:bg-secondary dark:data-[state=checked]:bg-accent/20 dark:focus:bg-accent/25 dark:focus:text-foreground';

function StatusOptionLabel({ label, count }: Pick<StatusOption<string>, 'label' | 'count'>) {
  return (
    <>
      {label}
      {count !== undefined && <span className="ml-2 tabular-nums opacity-75"> {count}</span>}
    </>
  );
}

export function LibraryStatusFilter<T extends string>({
  value,
  options,
  onChange,
}: StatusFilterProps<T>) {
  const statusValueId = useId();
  const selectedValues = Array.isArray(value) ? value : [value];
  const visibleOptions = getVisibleStatusOptions(options, selectedValues);
  const selectedOptions = visibleOptions.filter(option => selectedValues.includes(option.value));
  const summary = (
    <span className="min-w-0 truncate whitespace-nowrap">
      <span className="sr-only">Status:</span>{' '}
      {selectedOptions.map((option, index) => (
        <span key={option.value}>
          {index > 0 && ', '}
          {option.value === 'everything'
            ? 'All projects'
            : option.value === 'all'
              ? 'All books'
              : option.label}
          {option.count !== undefined && ` (${option.count})`}
        </span>
      ))}
    </span>
  );

  return (
    <>
      <div className="lg:hidden">
        {Array.isArray(value) ? (
          <DropdownMenu>
            <DropdownMenuTrigger
              type="button"
              className={`${triggerClassName} focus-visible:ring-ring focus-visible:ring-2 focus-visible:outline-none`}
            >
              {summary}
              <ChevronDown className="size-4 shrink-0 opacity-50" aria-hidden="true" />
            </DropdownMenuTrigger>
            <DropdownMenuContent
              className="max-h-[var(--radix-dropdown-menu-content-available-height)] min-w-52 overflow-y-auto"
              align="end"
            >
              {visibleOptions.map(option => (
                <DropdownMenuCheckboxItem
                  key={option.value}
                  checked={value.includes(option.value)}
                  onSelect={() => onChange(option.value)}
                  className={optionClassName}
                >
                  <StatusOptionLabel {...option} />
                </DropdownMenuCheckboxItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        ) : (
          <Select
            value={value}
            onValueChange={status => {
              const option = visibleOptions.find(option => option.value === status);
              if (option) onChange(option.value);
            }}
          >
            <SelectTrigger
              aria-labelledby={statusValueId}
              className={`${triggerClassName} [&>svg]:shrink-0`}
            >
              <SelectValue id={statusValueId}>{summary}</SelectValue>
            </SelectTrigger>
            <SelectContent
              collisionPadding={4}
              className="library-status-options min-w-52"
              style={{ '--status-rows': visibleOptions.length } as CSSProperties}
            >
              {visibleOptions.map(option => (
                <SelectItem key={option.value} value={option.value} className={optionClassName}>
                  <StatusOptionLabel {...option} />
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
      </div>
      <div className="hidden lg:block">
        <StatusChips value={value} options={options} onChange={onChange} />
      </div>
    </>
  );
}
