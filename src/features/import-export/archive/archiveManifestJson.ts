export const INVALID_ARCHIVE_SCHEMA_ERROR = 'Unsupported or invalid archive schema version';

export function parseArchiveManifestJson(text: string): Record<string, unknown> {
  let manifest: unknown;
  try {
    manifest = JSON.parse(text);
  } catch {
    throw new Error('Invalid archive manifest JSON');
  }
  if (typeof manifest !== 'object' || manifest === null || Array.isArray(manifest)) {
    throw new Error(INVALID_ARCHIVE_SCHEMA_ERROR);
  }
  return manifest as Record<string, unknown>;
}

const LEGACY_ARCHIVE_SCHEMA_VERSIONS = [1, 2, 4, 5] as const;

export type LegacyArchiveSchemaVersion = (typeof LEGACY_ARCHIVE_SCHEMA_VERSIONS)[number];

export function isLegacyArchiveSchemaVersion(value: unknown): value is LegacyArchiveSchemaVersion {
  return LEGACY_ARCHIVE_SCHEMA_VERSIONS.some(version => version === value);
}

export function getArchiveSchemaVersion(value: unknown): LegacyArchiveSchemaVersion | 3 {
  if (value === 3 || isLegacyArchiveSchemaVersion(value)) return value;
  throw new Error(INVALID_ARCHIVE_SCHEMA_ERROR);
}
