export function mergeSortedRows<T extends { id: string; name: string }>(
  rows: T[],
  id: string,
  patch: Partial<T>
): T[] {
  let changed = false;
  const next = rows.map(item => {
    if (item.id === id) {
      changed = true;
      return { ...item, ...patch };
    }
    return item;
  });
  return changed ? next.sort((a, b) => a.name.localeCompare(b.name)) : rows;
}
