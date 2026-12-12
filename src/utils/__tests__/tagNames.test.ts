import { describe, expect, it } from 'vitest';
import { createErrorResponse, createSuccessResponse } from '@/types/shared';
import { createTagOrReuseMatch, findTagByName, planImportTags, resolveTagIds } from '../tagNames';

const cats = { id: 'tag-cats', name: 'cats' };
const capitalCats = { id: 'tag-capital-cats', name: 'Cats' };

describe('planImportTags', () => {
  it('reuses tags across case, whitespace and Unicode composition', () => {
    const stars = { id: 'tag-stars', name: '\tétoiles\n' };
    const plan = planImportTags([cats, stars], ['CATS', ' Cats ', '\tcats', 'E\u0301TOILES']);

    expect(plan.namesToCreate).toStrictEqual([]);
    expect(plan.resolveTagId('CATS')).toBe(cats.id);
    expect(plan.resolveTagId('\tcats')).toBe(cats.id);
    expect(plan.resolveTagId('E\u0301TOILES')).toBe(stars.id);
  });

  it('creates one tag for CSV names that differ only by case', () => {
    const plan = planImportTags([], ['Dogs', 'dogs', 'DOGS', '  ']);

    expect(plan.namesToCreate).toEqual(['Dogs']);
    plan.addTag({ id: 'tag-dogs', name: 'Dogs' });
    expect(plan.resolveTagId('DOGS')).toBe('tag-dogs');
  });

  it('prefers the exact spelling when legacy case duplicates exist', () => {
    const plan = planImportTags([capitalCats, cats], ['cats', 'Cats']);

    expect(plan.resolveTagId('cats')).toBe('tag-cats');
    expect(plan.resolveTagId('Cats')).toBe('tag-capital-cats');
  });
});

describe('findTagByName', () => {
  it('matches ignoring case and surrounding whitespace', () => {
    expect(findTagByName([cats], '  CATS ')).toBe(cats);
    expect(findTagByName([cats], 'cat')).toBeUndefined();
  });

  it('prefers an exact match, then the same case-insensitive match in any order', () => {
    expect(findTagByName([capitalCats, cats], 'cats')).toBe(cats);
    expect(findTagByName([cats, capitalCats], 'Cats')).toBe(capitalCats);
    expect(findTagByName([cats, capitalCats], 'CATS')).toBe(capitalCats);
    expect(findTagByName([capitalCats, cats], 'CATS')).toBe(capitalCats);
  });

  it('prefers the raw spelling over another Unicode composition of it', () => {
    const composed = { id: 'tag-nfc', name: 'Caf\u00e9' };
    const decomposed = { id: 'tag-nfd', name: 'Cafe\u0301' };

    expect(findTagByName([composed, decomposed], 'Cafe\u0301')).toBe(decomposed);
    expect(findTagByName([decomposed, composed], 'Caf\u00e9')).toBe(composed);
    expect(findTagByName([composed], 'Cafe\u0301')).toBe(composed);
  });
});

describe('createTagOrReuseMatch', () => {
  it('reuses a tag created at the same moment when the create is rejected', async () => {
    const rejection = createErrorResponse(new Error('A tag named "cats" already exists.'));

    const result = await createTagOrReuseMatch(
      'CATS',
      async () => rejection,
      async () => createSuccessResponse([cats])
    );

    expect(result).toEqual(createSuccessResponse(cats));
  });

  it('returns the original error when no matching tag exists', async () => {
    const rejection = createErrorResponse(new Error('Network down'));

    const result = await createTagOrReuseMatch(
      'CATS',
      async () => rejection,
      async () => createSuccessResponse([])
    );

    expect(result).toBe(rejection);
  });
});

it('resolves each tag once in input order and creates only missing names', async () => {
  const created: string[] = [];
  const ids = await resolveTagIds(
    ['cats', 'Dogs', 'CATS', 'dogs', 'fish'],
    async () =>
      createSuccessResponse([
        { id: 'tag-fish', name: 'fish' },
        { id: 'tag-padded', name: ' cats ' },
      ]),
    async ({ name }) => {
      created.push(name);
      return createSuccessResponse({ id: `tag-${name}`, name });
    }
  );

  expect(created).toStrictEqual(['Dogs']);
  expect(ids).toStrictEqual(['tag-padded', 'tag-Dogs', 'tag-fish']);
});
