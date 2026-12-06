import { StatusLabel, type StatusLabelProps } from './StatusLabel';

export function StatusPill(props: StatusLabelProps) {
  return (
    <span className="border-border bg-card text-foreground inline-flex shrink-0 items-center rounded-full border px-2.5 py-1 text-xs font-medium">
      <StatusLabel {...props} />
    </span>
  );
}
