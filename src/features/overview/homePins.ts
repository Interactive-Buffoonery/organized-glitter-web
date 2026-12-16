export function splitHomeItems<T extends { key: string }>(items: T[], keys: string[]) {
  const byKey = new Map(items.map(item => [item.key, item]));
  const pinned = keys.flatMap(key => byKey.get(key) ?? []);
  const selected = new Set(keys);
  return { pinned, remaining: items.filter(item => !selected.has(item.key)) };
}

export function orderHomePins(keys: string[], visible: string[]) {
  const selected = new Set(visible);
  let index = 0;
  return keys.map(key => (selected.has(key) ? visible[index++] : key));
}
