import type { LoadedCollection } from '../../../../src/Contexts/Backups/application/index.js';
import type {
  LoadDatabaseCopyRequest,
  LoadDatabaseCopyResult
} from '../../../../src/Contexts/Backups/application/services/LoadDatabaseCopy.js';
import { CopyManifest } from '../../../../src/Contexts/Backups/domain/index.js';
import {
  collectionSummary,
  manifestPrimitives
} from '../../../Contexts/Backups/__fixtures__/copies.js';

export const COPY_NAME = 'agro-20261225T031500Z-1f2e3d4c.tar.gz.age';

const LOADED: LoadedCollection[] = [
  { name: 'users', documents: 3, indexes: 2 },
  { name: 'plants', documents: 5, indexes: 4 }
];

/**
 * Loads nothing. The manifest lists one document and one index more than the
 * loaded ones, so that a line cannot show one number twice. It records when the step before the write ends.
 */
export const fakeLoadDatabaseCopy = (steps: string[]) => {
  const manifest = CopyManifest.fromPrimitives(
    manifestPrimitives({
      collections: LOADED.map(({ name, documents, indexes }) =>
        collectionSummary({
          name,
          documents: documents + 1,
          indexes: indexes + 1
        })
      )
    })
  );

  return {
    execute: jest.fn(
      async ({
        beforeWrite
      }: LoadDatabaseCopyRequest = {}): Promise<LoadDatabaseCopyResult> => {
        await beforeWrite?.({ name: COPY_NAME, manifest });
        steps.push('load');
        return { name: COPY_NAME, manifest, loaded: LOADED };
      }
    )
  };
};
