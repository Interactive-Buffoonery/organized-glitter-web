type Receipt = { source?: string; batch: string; created: string; pending: string };
export function groupImports(receipts: Receipt[]) {
  const batches = new Map<
    string,
    Omit<Receipt, 'pending' | 'source'> & {
      stock?: number;
      colors?: number;
      kits: number;
      pending: number;
    }
  >();
  for (const { batch, created, pending, source } of receipts) {
    const row = batches.get(batch) ?? { batch, created, kits: 0, pending: 0 };
    if (source?.startsWith('stock-')) row.stock = (row.stock ?? 0) + 1;
    else if (source?.startsWith('custom-color-')) row.colors = (row.colors ?? 0) + 1;
    else row.kits++;
    row.pending += JSON.parse(pending).length;
    batches.set(batch, row);
  }
  return [...batches.values()];
}

export function quantity(count: number, noun: string) {
  return `${count} ${noun}${count === 1 ? '' : 's'}`;
}

export function undoSummary(
  { removed, restored, kept }: { removed: number; restored: number; kept: number },
  kitsOnly: boolean
) {
  const noun = kitsOnly ? 'kit' : 'item';
  return [
    removed && `${quantity(removed, noun)} removed.`,
    restored && `${quantity(restored, 'kit')} restored.`,
    kept && `${quantity(kept, 'edited ' + noun)} kept.`,
  ]
    .filter(Boolean)
    .join(' ');
}
