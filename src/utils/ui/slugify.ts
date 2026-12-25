export const generateSlug = (text: string): string => {
  return text
    .toString()
    .toLowerCase()
    .trim()
    .replace(/[^a-zA-Z0-9]+/g, '-') // Replace non-alphanumeric chars with hyphens
    .replace(/^-+|-+$/g, ''); // Remove leading/trailing hyphens
};

// Try numeric suffixes after a collision, then use an unchecked timestamp as a fallback.
export const generateUniqueSlug = async (
  text: string,
  checkExists: (slug: string) => Promise<boolean>,
  maxAttempts: number = 100
): Promise<string> => {
  const baseSlug = generateSlug(text);

  if (!baseSlug) {
    return generateUniqueSlug('tag', checkExists, maxAttempts);
  }

  const baseExists = await checkExists(baseSlug);
  if (!baseExists) {
    return baseSlug;
  }

  for (let i = 2; i <= maxAttempts; i++) {
    const candidateSlug = `${baseSlug}-${i}`;
    const exists = await checkExists(candidateSlug);
    if (!exists) {
      return candidateSlug;
    }
  }

  const timestamp = Date.now();
  return `${baseSlug}-${timestamp}`;
};
