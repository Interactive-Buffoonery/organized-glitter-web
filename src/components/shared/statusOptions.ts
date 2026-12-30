export type StatusOption<T extends string> = { value: T; label: string; count?: number };
export type StatusFilterProps<T extends string> = {
  value: T | T[];
  options: StatusOption<T>[];
  onChange: (value: T) => void;
};

export function getVisibleStatusOptions<T extends string>(
  options: StatusOption<T>[],
  selected: T[]
) {
  return options.filter(
    (option, index) => index === 0 || option.count !== 0 || selected.includes(option.value)
  );
}
