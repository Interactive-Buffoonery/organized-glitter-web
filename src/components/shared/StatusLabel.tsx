import StatusDot from './StatusDot';

export interface StatusLabelProps {
  label: string;
  dotClassName: string;
}

export interface StatusOption<T extends string> extends StatusLabelProps {
  value: T;
}

export function StatusLabel({ label, dotClassName }: StatusLabelProps) {
  return (
    <span className="inline-flex min-w-0 items-center gap-2">
      <StatusDot dotClassName={dotClassName} />
      <span>{label}</span>
    </span>
  );
}
