type Receipt = { batch: string; created: string; pending: string };
export function groupImports(receipts: Receipt[]) {
  const batches = new Map<string, Omit<Receipt, 'pending'> & { kits: number; pending: number }>();
  for (const { batch, created, pending } of receipts) {
    const row = batches.get(batch) ?? { batch, created, kits: 0, pending: 0 };
    row.kits++;
    row.pending += JSON.parse(pending).length;
    batches.set(batch, row);
  }
  return [...batches.values()];
}
