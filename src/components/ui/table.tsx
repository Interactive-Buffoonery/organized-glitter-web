import * as React from 'react';

import { cn } from '@/lib/utils';

function Table({ className, ...props }: React.ComponentProps<'table'>) {
  return (
    <div data-slot="table-container" className="relative w-full overflow-x-auto">
      <table
        data-slot="table"
        className={cn('w-full caption-bottom text-sm', className)}
        {...props}
      />
    </div>
  );
}

function TableHeader({ className, ...props }: React.ComponentProps<'thead'>) {
  return <thead data-slot="table-header" className={cn('[&_tr]:border-b', className)} {...props} />;
}

function TableBody({ className, ref, ...props }: React.ComponentProps<'tbody'>) {
  const body = React.useRef<HTMLTableSectionElement>(null);
  // Keep a row highlighted while a menu or dialog opened from it is showing.
  React.useEffect(() => {
    if (!body.current) return;
    const observer = new MutationObserver(changes => {
      for (const { target } of changes) {
        const row = (target as Element).closest('tr');
        row?.toggleAttribute('data-expanded', !!row.querySelector('[aria-expanded="true"]'));
      }
    });
    observer.observe(body.current, { subtree: true, attributeFilter: ['aria-expanded'] });
    return () => observer.disconnect();
  }, []);
  React.useImperativeHandle(ref, () => body.current!, []);
  return (
    <tbody
      ref={body}
      data-slot="table-body"
      className={cn('[&_tr:last-child]:border-0', className)}
      {...props}
    />
  );
}

function TableRow({ className, ...props }: React.ComponentProps<'tr'>) {
  return (
    <tr
      data-slot="table-row"
      className={cn(
        'hover:bg-muted/50 data-expanded:bg-muted/50 data-[state=selected]:bg-muted border-b transition-colors',
        className
      )}
      {...props}
    />
  );
}

function TableHead({ className, ...props }: React.ComponentProps<'th'>) {
  return (
    <th
      data-slot="table-head"
      className={cn(
        'text-foreground h-10 px-2 text-left align-middle font-medium whitespace-nowrap',
        className
      )}
      {...props}
    />
  );
}

function TableCell({ className, ...props }: React.ComponentProps<'td'>) {
  return (
    <td
      data-slot="table-cell"
      className={cn('p-2 align-middle whitespace-nowrap', className)}
      {...props}
    />
  );
}

export { Table, TableHeader, TableBody, TableHead, TableRow, TableCell };
