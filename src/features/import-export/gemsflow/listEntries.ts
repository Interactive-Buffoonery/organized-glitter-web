type Key = { code: string; catalog?: string };
function key(row: Key) {
  return JSON.stringify([row.catalog?.trim().toLowerCase(), row.code.trim().toLowerCase()]);
}

export function newListEntries<T extends Key & { itemId: string }>(
  rows: readonly T[],
  saved: readonly Key[],
  imported: ReadonlySet<string>
) {
  const existing = new Set(saved.map(key));
  return rows.filter(row => {
    const value = key(row);
    if (imported.has(row.itemId) || existing.has(value)) return false;
    existing.add(value);
    return true;
  });
}
