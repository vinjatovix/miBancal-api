import type { Opened } from '../../../../../../src/Contexts/Agro/LocationSharing/application/services/GardenAccess.js';
import type { UserSessionInfo } from '../../../../../../src/Contexts/Auth/application/index.js';
import { createUserId } from '../../../../../../src/Contexts/Auth/domain/UserId.js';
import { DomainNotFoundException } from '../../../../../../src/Contexts/shared/domain/errors/index.js';
import { LocationFactory } from '../../../Locations/domain/mothers/LocationFactory.js';
import { SharedGarden } from '../../fixtures/SharedGarden.js';

type OpenRecord = (
  garden: SharedGarden,
  user: UserSessionInfo
) => Promise<Opened<{ id: string }>>;

const RECORDS: Array<[string, OpenRecord]> = [
  [
    'location',
    ({ gardenAccess, shared }, user) =>
      gardenAccess.openLocation(shared.id, user.id)
  ],
  [
    'bed',
    (garden, user) =>
      garden.gardenAccess.openBed(garden.addBed(garden.shared).id, user.id)
  ],
  [
    'crop',
    (garden, user) =>
      garden.gardenAccess.openCrop(
        garden.addCrop(garden.addBed(garden.shared)).id,
        user.id
      )
  ],
  [
    'seed lot',
    (garden, user) =>
      garden.gardenAccess.openSeedLot(
        garden.addSeedLot(garden.owner).id,
        user.id
      )
  ]
];

describe('GardenAccess', () => {
  let garden: SharedGarden;

  beforeEach(() => {
    garden = new SharedGarden();
  });

  describe.each(RECORDS)('one %s', (_name, open) => {
    it('opens for its owner', async () => {
      await expect(open(garden, garden.owner)).resolves.toMatchObject({
        ownerId: garden.owner.id,
        permission: 'owner'
      });
    });

    it('opens for an editor in the name of the owner', async () => {
      await expect(open(garden, garden.editor)).resolves.toMatchObject({
        ownerId: garden.owner.id,
        permission: 'editor'
      });
    });

    it('does not exist for a former editor', async () => {
      await garden.endAccess();

      await expect(open(garden, garden.editor)).rejects.toThrow(
        DomainNotFoundException
      );
    });

    it('does not exist for a stranger', async () => {
      await expect(open(garden, garden.stranger)).rejects.toThrow(
        DomainNotFoundException
      );
    });
  });

  it('keeps the other locations of the owner closed to an editor', async () => {
    const { gardenAccess, editor, unshared } = garden;
    const bed = garden.addBed(unshared);
    const crop = garden.addCrop(bed);

    await expect(
      gardenAccess.openLocation(unshared.id, editor.id)
    ).rejects.toThrow(DomainNotFoundException);
    await expect(gardenAccess.openBed(bed.id, editor.id)).rejects.toThrow(
      DomainNotFoundException
    );
    await expect(gardenAccess.openCrop(crop.id, editor.id)).rejects.toThrow(
      DomainNotFoundException
    );
  });

  it('opens a bed without location only for its owner', async () => {
    const { gardenAccess, editor, owner } = garden;
    const bed = garden.addBed(garden.shared, { locationId: null });

    await expect(gardenAccess.openBed(bed.id, owner.id)).resolves.toMatchObject(
      { permission: 'owner' }
    );
    await expect(gardenAccess.openBed(bed.id, editor.id)).rejects.toThrow(
      DomainNotFoundException
    );
  });

  it('does not trust an access whose owner is not the owner of the bed', async () => {
    const { gardenAccess, editor, shared, stranger } = garden;
    const bed = garden.addBed(shared, { userId: createUserId(stranger.id) });
    const crop = garden.addCrop(bed);

    await expect(gardenAccess.openBed(bed.id, editor.id)).rejects.toThrow(
      DomainNotFoundException
    );
    await expect(gardenAccess.openCrop(crop.id, editor.id)).rejects.toThrow(
      DomainNotFoundException
    );
    await expect(gardenAccess.openBeds([bed.id], editor.id)).resolves.toEqual(
      []
    );
    await expect(gardenAccess.openCrops([crop.id], editor.id)).resolves.toEqual(
      []
    );
  });

  it('closes a deleted location even while its access is still stored', async () => {
    const { gardenAccess, editor, owner, locationRepository, shared } = garden;
    locationRepository.addToStorage(
      LocationFactory.deleted({ id: shared.id, userId: shared.userId })
    );

    for (const user of [editor, owner]) {
      await expect(
        gardenAccess.openLocation(shared.id, user.id)
      ).rejects.toThrow(DomainNotFoundException);
    }
  });

  describe('a set of records', () => {
    it('answers own and shared beds and leaves out the rest', async () => {
      const own = garden.addBed(garden.editorsOwn);
      const shared = garden.addBed(garden.shared);
      const unshared = garden.addBed(garden.unshared);

      const beds = await garden.gardenAccess.openBeds(
        [own.id, shared.id, unshared.id],
        garden.editor.id
      );

      expect(
        beds.map(({ record, ownerId, permission }) => [
          record.id,
          ownerId,
          permission
        ])
      ).toEqual([
        [own.id, garden.editor.id, 'owner'],
        [shared.id, garden.owner.id, 'editor']
      ]);
    });

    it('answers own and shared locations and leaves out the rest', async () => {
      const locations = await garden.gardenAccess.openLocations(
        [garden.editorsOwn.id, garden.shared.id, garden.unshared.id],
        garden.editor.id
      );

      expect(locations.map(({ record }) => record.id)).toEqual([
        garden.editorsOwn.id,
        garden.shared.id
      ]);
    });

    it('answers own and shared crops and leaves out the rest', async () => {
      const own = garden.addCrop(garden.addBed(garden.editorsOwn));
      const shared = garden.addCrop(garden.addBed(garden.shared));
      const unshared = garden.addCrop(garden.addBed(garden.unshared));

      const crops = await garden.gardenAccess.openCrops(
        [own.id, shared.id, unshared.id],
        garden.editor.id
      );

      expect(crops.map(({ record }) => record.id)).toEqual([own.id, shared.id]);
    });
  });

  describe('number of queries', () => {
    it('reads nothing but the record for its owner', async () => {
      const crop = garden.addCrop(garden.addBed(garden.shared));

      await garden.gardenAccess.openCrop(crop.id, garden.owner.id);
      await garden.gardenAccess.openCrops([crop.id], garden.owner.id);

      expect(garden.plantInstanceRepository.anyOwnerQueries).toHaveLength(2);
      garden.bedRepository.assertAnyOwnerQueriesCount(0);
      expect(garden.locationAccessRepository.calls).toEqual([]);
    });

    it('reads the bed and the access of a crop for an editor', async () => {
      const crop = garden.addCrop(garden.addBed(garden.shared));

      await garden.gardenAccess.openCrop(crop.id, garden.editor.id);

      expect(garden.plantInstanceRepository.anyOwnerQueries).toHaveLength(1);
      garden.bedRepository.assertAnyOwnerQueriesCount(1);
      garden.locationRepository.assertAnyOwnerQueriesCount(0);
      expect(garden.locationAccessRepository.calls).toEqual([
        'findByEditorAndLocation'
      ]);
    });

    it('reads each collection once for a set of crops of an editor', async () => {
      const crops = [garden.shared, garden.shared, garden.unshared].map(
        (location) => garden.addCrop(garden.addBed(location))
      );

      await garden.gardenAccess.openCrops(
        crops.map(({ id }) => id),
        garden.editor.id
      );

      expect(garden.plantInstanceRepository.anyOwnerQueries).toHaveLength(1);
      garden.bedRepository.assertAnyOwnerQueriesCount(1);
      expect(garden.locationAccessRepository.calls).toEqual([
        'findByEditorAndLocations'
      ]);
    });
  });
});
