export function CountGrid({ items }: { items: Array<{ label: string; value: number | string }> }) {
  return (
    <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      {items.map(item => (
        <div key={item.label} className="border-border bg-muted rounded-lg border p-3">
          <dt className="text-muted-foreground text-xs">{item.label}</dt>
          <dd className="mt-1 text-lg font-semibold">{item.value}</dd>
        </div>
      ))}
    </dl>
  );
}
