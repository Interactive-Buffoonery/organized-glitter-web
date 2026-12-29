import type { LegacyNextUp, RandomizerTarget } from '@/types/randomizer';

type PickIdentity = Pick<RandomizerTarget, 'targetType' | 'id'>;

export function nextUpKey(target: PickIdentity) {
  return target.targetType + ':' + target.id;
}

export function visibleNextUp<T extends PickIdentity>(
  keys: string[],
  targets: T[],
  saved: T[] = []
) {
  const byKey = new Map([...saved, ...targets].map(target => [nextUpKey(target), target]));
  return keys.flatMap(key => byKey.get(key) ?? []);
}

export function toggleNextUp(keys: string[], target: PickIdentity) {
  const key = nextUpKey(target);
  return keys.includes(key) ? keys.filter(item => item !== key) : [key, ...keys];
}

export function toggleLegacyNextUp(
  current: LegacyNextUp,
  target: Pick<RandomizerTarget, 'targetType' | 'id' | 'mode' | 'title' | 'subtitle' | 'href'>
): LegacyNextUp {
  const { id, mode, targetType, title, subtitle, href } = target;
  const targets = { ...current.targets };
  if (targets[mode]?.id === id) delete targets[mode];
  else
    targets[mode] = {
      id,
      mode,
      targetType,
      title,
      subtitle,
      href,
      savedAt: new Date().toISOString(),
    };
  return { version: 1, targets };
}
