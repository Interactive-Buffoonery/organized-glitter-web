import * as React from 'react';

export function FormatChip({ children }: { children: React.ReactNode }) {
  return (
    <span className="border-border/60 bg-muted/60 text-foreground inline-flex items-center rounded-sm border px-1.5 py-0.5 font-mono text-[10px] leading-none tracking-tight">
      {children}
    </span>
  );
}
