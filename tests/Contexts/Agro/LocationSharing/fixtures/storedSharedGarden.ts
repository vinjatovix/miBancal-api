import type { DbTestContext } from '../../../../shared/infrastructure/persistence/mongo/dbTestContext.js';
import { SharedGarden } from './SharedGarden.js';

type StoredSharedGarden = {
  ownerId: string;
  editorId: string;
  sharedId: string;
  unsharedId: string;
};

/** The people and the locations of `SharedGarden`, in the database. */
export const storedSharedGarden = async ({
  container
}: DbTestContext): Promise<StoredSharedGarden> => {
  const garden = new SharedGarden();
  const accesses = await garden.locationAccessRepository.findAllByEditor(
    garden.editor.id
  );

  for (const location of [garden.shared, garden.unshared]) {
    await container.resolve('locationRepository').create(location);
  }
  for (const access of accesses) {
    await container.resolve('locationAccessRepository').create(access);
  }

  return {
    ownerId: garden.owner.id,
    editorId: garden.editor.id,
    sharedId: garden.shared.id,
    unsharedId: garden.unshared.id
  };
};
