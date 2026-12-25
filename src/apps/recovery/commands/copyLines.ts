import type { LoadedCollection } from '../../../Contexts/Backups/application/index.js';
import type { VerifiedCopy } from '../../../Contexts/Backups/application/services/LoadDatabaseCopy.js';
import type { CopyManifest } from '../../../Contexts/Backups/domain/index.js';

export const copyLines = ({ name, manifest }: VerifiedCopy): string[] => {
  const { createdAt, appVersion, serverVersion } = manifest.toPrimitives();

  return [
    `Copy: ${name}`,
    `Made at (UTC): ${createdAt}`,
    `By the version ${appVersion} of the application, from MongoDB ${serverVersion}`,
    'The copy is complete and unaltered'
  ];
};

export const loadedLines = (
  manifest: CopyManifest,
  loaded: readonly LoadedCollection[]
): string[] => {
  const listed = new Map(
    manifest.collections.map((collection) => [collection.name, collection])
  );

  const total = loaded.reduce((sum, { documents }) => sum + documents, 0);

  return [
    ...loaded.map(
      ({ name, documents, indexes }) =>
        `  ${name}: ${documents} of ${listed.get(name)?.documents} documents, ${indexes} of ${listed.get(name)?.indexes} indexes`
    ),
    `Total: ${loaded.length} collections, ${total} documents`
  ];
};
