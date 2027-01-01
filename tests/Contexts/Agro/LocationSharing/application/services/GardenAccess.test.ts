import { randomBedId } from '../../../../../../src/Contexts/Agro/Beds/domain/BedId.js';
import type { Bed } from '../../../../../../src/Contexts/Agro/Beds/domain/entities/Bed.js';
import type {
  Opened,
  WorkOnCrop
} from '../../../../../../src/Contexts/Agro/LocationSharing/application/services/GardenAccess.js';
import type { PlantInstance } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/entities/PlantInstance.js';
import { CropEndReason } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/entities/types/index.js';
import type { UserSessionInfo } from '../../../../../../src/Contexts/Auth/application/index.js';
import { createUserId } from '../../../../../../src/Contexts/Auth/domain/UserId.js';
import {
  DomainNotFoundException,
  InvalidArgumentException
} from '../../../../../../src/Contexts/shared/domain/errors/index.js';
import { CalendarDate } from '../../../../../../src/shared/domain/value-objects/CalendarDate.js';
import { LocationFactory } from '../../../Locations/domain/mothers/LocationFactory.js';
import { PlantInstanceMother } from '../../../PlantInstances/domain/mothers/PlantInstanceMother.js';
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

  describe('the crops in the places that someone can open', () => {
    const openIds = async (
      crops: readonly PlantInstance[],
      user: UserSessionInfo = garden.editor
    ): Promise<string[]> => [
      ...(await garden.gardenAccess.cropsInOpenPlaces(
        crops.map(({ id }) => id),
        garden.owner.id,
        user.id
      ))
    ];

    it('are those of the shared location among those of several', async () => {
      const open = [
        garden.addCrop(garden.addBed(garden.shared)),
        garden.addCrop(garden.addBed(garden.shared))
      ];
      const closed = garden.addCrop(garden.addBed(garden.unshared));

      expect(await openIds([open[0]!, closed, open[1]!])).toEqual(
        open.map(({ id }) => id)
      );
    });

    it('count a removed crop by the last bed where it stood', async () => {
      const [shared, unshared] = [garden.shared, garden.unshared].map(
        (location) => garden.addBed(location)
      );
      const [open, closed] = [shared!, unshared!].map((bed) => {
        const crop = PlantInstanceMother.removedWith(
          CropEndReason.HARVESTED,
          undefined,
          { userId: createUserId(garden.owner.id), bedId: bed.id }
        );
        garden.plantInstanceRepository.addToStorage(crop);
        return crop;
      });

      expect(await openIds([open!, closed!])).toEqual([open!.id]);
    });

    it('count a deleted bed by its location', async () => {
      const open = garden.addCrop(garden.addDeletedBed(garden.shared));
      const closed = garden.addCrop(garden.addDeletedBed(garden.unshared));

      expect(await openIds([open, closed])).toEqual([open.id]);
    });

    it('leave out a crop in a bed without location, except for its owner', async () => {
      const crop = garden.addCrop(
        garden.addBed(garden.shared, { locationId: null })
      );

      expect(await openIds([crop])).toEqual([]);
      expect(await openIds([crop], garden.owner)).toEqual([crop.id]);
    });

    it('leave out a crop that is not stored and one of another owner', async () => {
      const foreign = garden.addCrop(garden.addBed(garden.editorsOwn));
      const unknown = PlantInstanceMother.create();

      for (const user of [garden.editor, garden.owner]) {
        expect(await openIds([foreign, unknown], user)).toEqual([]);
      }
    });

    it('leave out a crop of the owner in a bed of someone else', async () => {
      const crop = garden.addCrop(garden.addBed(garden.editorsOwn), {
        userId: createUserId(garden.owner.id)
      });

      expect(await openIds([crop])).toEqual([]);
    });

    it('are all the stored ones for the owner', async () => {
      const crops = [garden.shared, garden.unshared].map((location) =>
        garden.addCrop(garden.addBed(location))
      );

      expect(await openIds(crops, garden.owner)).toEqual(
        crops.map(({ id }) => id)
      );
    });

    it('are none once the access ended', async () => {
      const crop = garden.addCrop(garden.addBed(garden.shared));
      await garden.endAccess();

      expect(await openIds([crop])).toEqual([]);
    });

    it('take one query of accesses for many beds', async () => {
      const crops = [garden.shared, garden.shared, garden.unshared].map(
        (location) => garden.addCrop(garden.addBed(location))
      );
      garden.locationAccessRepository.calls.length = 0;

      await openIds(crops);

      expect(garden.locationAccessRepository.calls).toEqual([
        'findByEditorAndLocations'
      ]);
    });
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

    it.each([
      ['owner', 2, 0, []],
      ['owner', 50, 0, []],
      ['editor', 2, 1, ['findAllByEditor']],
      ['editor', 50, 1, ['findAllByEditor']]
    ] as const)(
      'is fixed when the %s records work on %i crops',
      async (role, count, bedQueries, accessQueries) => {
        const crops = Array.from({ length: count }, () =>
          garden.addMovedCrop(
            [garden.addBed(garden.shared), garden.addBed(garden.shared)],
            ['2026-05-01']
          )
        );

        await garden.gardenAccess.openWorkedCrops(
          crops.map(({ id }) => id),
          CalendarDate.parse('2026-04-01', 'date'),
          garden[role].id
        );

        expect(garden.plantInstanceRepository.anyOwnerQueries).toHaveLength(1);
        garden.bedRepository.assertAnyOwnerQueriesCount(bedQueries);
        expect(garden.locationAccessRepository.calls).toEqual(accessQueries);
      }
    );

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

  describe('the places that a user can open', () => {
    it('groups the locations shared by one owner', async () => {
      const { gardenAccess, editor, owner, shared, unshared } = garden;
      garden.share(unshared, editor);

      await expect(gardenAccess.reachOf(editor.id)).resolves.toEqual({
        ownerId: editor.id,
        shared: [
          {
            ownerId: owner.id,
            locationIds: expect.arrayContaining([
              shared.id,
              unshared.id
            ]) as unknown
          }
        ]
      });
    });

    it('keeps each owner apart', async () => {
      const { gardenAccess, editor, owner, shared, stranger } = garden;
      const other = garden.addLocation(stranger, 'Huerta de otra persona');
      garden.share(other, editor);

      const reach = await gardenAccess.reachOf(editor.id);

      expect(new Set(reach.shared)).toEqual(
        new Set([
          { ownerId: owner.id, locationIds: [shared.id] },
          { ownerId: stranger.id, locationIds: [other.id] }
        ])
      );
    });

    it('reads no access when only own places are asked for', async () => {
      const { gardenAccess, editor, locationAccessRepository } = garden;

      await expect(gardenAccess.reachOf(editor.id, ['owner'])).resolves.toEqual(
        { ownerId: editor.id, shared: [] }
      );
      expect(locationAccessRepository.calls).toEqual([]);
    });

    it('leaves out the user when only shared places are asked for', async () => {
      const { gardenAccess, editor, owner, shared } = garden;

      await expect(
        gardenAccess.reachOf(editor.id, ['editor'])
      ).resolves.toEqual({
        shared: [{ ownerId: owner.id, locationIds: [shared.id] }]
      });
    });

    it('holds only the user when nobody shares with them', async () => {
      const { gardenAccess, stranger, bedRepository } = garden;

      await expect(gardenAccess.reachOf(stranger.id)).resolves.toEqual({
        ownerId: stranger.id,
        shared: []
      });
      await expect(gardenAccess.bedReachOf(stranger.id)).resolves.toEqual({
        ownerId: stranger.id,
        sharedBeds: []
      });
      expect(bedRepository.sharedLocationQueries).toEqual([]);
    });

    it('loses the locations of an ended access', async () => {
      const { gardenAccess, editor } = garden;
      garden.addBed(garden.shared);
      await garden.endAccess();

      await expect(gardenAccess.reachOf(editor.id)).resolves.toEqual({
        ownerId: editor.id,
        shared: []
      });
      await expect(gardenAccess.bedReachOf(editor.id)).resolves.toEqual({
        ownerId: editor.id,
        sharedBeds: []
      });
    });

    it('answers the active beds of the shared locations in one query', async () => {
      const { gardenAccess, editor, owner, bedRepository } = garden;
      const beds = [garden.addBed(garden.shared), garden.addBed(garden.shared)];
      garden.addBed(garden.unshared);
      garden.addBed(garden.editorsOwn);
      garden.addDeletedBed(garden.shared);

      const reach = await gardenAccess.bedReachOf(editor.id);

      expect(reach.ownerId).toBe(editor.id);
      expect(reach.sharedBeds).toHaveLength(1);
      expect(reach.sharedBeds[0]?.ownerId).toBe(owner.id);
      expect(new Set(reach.sharedBeds[0]?.bedIds)).toEqual(
        new Set(beds.map(({ id }) => id))
      );
      expect(bedRepository.sharedLocationQueries).toHaveLength(1);
    });
  });

  describe('the location where a bed is now', () => {
    it('is answered for deleted beds and left out for beds without one', async () => {
      const { gardenAccess, shared, unshared, bedRepository } = garden;
      const active = garden.addBed(shared);
      const deleted = garden.addDeletedBed(unshared);
      const nowhere = garden.addBed(shared, { locationId: null });

      const locations = await gardenAccess.locationsOfBeds([
        active.id,
        deleted.id,
        nowhere.id
      ]);

      expect(locations).toEqual(
        new Map([
          [active.id, shared.id],
          [deleted.id, unshared.id]
        ])
      );
      bedRepository.assertAnyOwnerQueriesCount(1);
    });
  });

  describe('work on a crop', () => {
    const SOWN_BEFORE_THE_MOVE = '2026-04-01';
    const MOVE_DAY = '2026-05-01';
    const AFTER_THE_MOVE = '2026-06-01';
    const BEFORE_SOWING = '2026-01-01';

    const workOn = (
      crop: PlantInstance,
      day: string,
      namedBeds: readonly Bed[] = []
    ): WorkOnCrop => ({
      cropId: crop.id,
      namedBedIds: namedBeds.map(({ id }) => id),
      bedOf: (worked) => {
        const bedId = worked.bedOn(CalendarDate.parse(day, 'date'));
        if (bedId === undefined) {
          throw new InvalidArgumentException('No bed', { date: 'no bed' });
        }

        return bedId;
      }
    });

    const refusalOf = async (
      work: WorkOnCrop,
      user: UserSessionInfo
    ): Promise<Error> => {
      const refusal: unknown = await garden.gardenAccess
        .openWorkedCrop(work, user.id)
        .then(
          () => undefined,
          (error: unknown) => error
        );
      expect(refusal).toBeInstanceOf(Error);

      return refusal as Error;
    };

    const expectNotFoundNaming = (
      refusal: Error,
      named: string,
      hidden: readonly string[]
    ): void => {
      expect(refusal).toBeInstanceOf(DomainNotFoundException);
      expect(refusal.message).toContain(named);
      for (const id of hidden) expect(refusal.message).not.toContain(id);
    };

    it.each(['owner', 'editor'] as const)(
      'opens for its %s with the bed and the owner of the garden',
      async (role) => {
        const bed = garden.addBed(garden.shared);
        const crop = garden.addCrop(bed);

        const worked = await garden.gardenAccess.openWorkedCrop(
          workOn(crop, AFTER_THE_MOVE),
          garden[role].id
        );

        expect(worked.ownerId).toBe(garden.owner.id);
        expect(worked.crop.id).toBe(crop.id);
        expect(worked.bedId).toBe(bed.id);
        expect(worked.bed?.id).toBe(bed.id);
      }
    );

    it('opens a removed crop whose last bed is shared', async () => {
      const crop = garden.addCrop(
        garden.addBed(garden.shared),
        PlantInstanceMother.ending(CropEndReason.HARVESTED)
      );

      await expect(
        garden.gardenAccess.openWorkedCrop(
          workOn(crop, AFTER_THE_MOVE),
          garden.editor.id
        )
      ).resolves.toMatchObject({ ownerId: garden.owner.id });
    });

    it('opens a crop whose bed was deleted', async () => {
      const bed = garden.addDeletedBed(garden.shared);
      const crop = garden.addCrop(bed);

      const worked = await garden.gardenAccess.openWorkedCrop(
        workOn(crop, AFTER_THE_MOVE),
        garden.editor.id
      );

      expect(worked.bed?.id).toBe(bed.id);
    });

    it('does not exist when no crop has that id', async () => {
      const crop = PlantInstanceMother.create();

      for (const user of [garden.owner, garden.editor]) {
        expectNotFoundNaming(
          await refusalOf(workOn(crop, AFTER_THE_MOVE), user),
          crop.id,
          []
        );
      }
    });

    it('does not exist for a stranger, not even for a day without a bed', async () => {
      const bed = garden.addBed(garden.shared);
      const crop = garden.addCrop(bed);

      expectNotFoundNaming(
        await refusalOf(workOn(crop, BEFORE_SOWING), garden.stranger),
        crop.id,
        [bed.id]
      );
    });

    it('does not exist for an editor once the crop left for an unshared location', async () => {
      const [before, now] = [
        garden.addBed(garden.shared),
        garden.addBed(garden.unshared)
      ];
      const crop = garden.addMovedCrop([before, now], [MOVE_DAY]);
      const work = workOn(crop, SOWN_BEFORE_THE_MOVE);

      expectNotFoundNaming(await refusalOf(work, garden.editor), crop.id, [
        before.id,
        now.id
      ]);
      await expect(
        garden.gardenAccess.openWorkedCrop(work, garden.owner.id)
      ).resolves.toMatchObject({ bedId: before.id });
    });

    it('does not exist for an editor when a removed crop last stood in an unshared location', async () => {
      const last = garden.addBed(garden.unshared);
      const crop = garden.addMovedCrop(
        [garden.addBed(garden.shared), last],
        [MOVE_DAY],
        PlantInstanceMother.ending(CropEndReason.HARVESTED)
      );

      expectNotFoundNaming(
        await refusalOf(workOn(crop, SOWN_BEFORE_THE_MOVE), garden.editor),
        crop.id,
        [last.id]
      );
    });

    it.each(['origin', 'destination'] as const)(
      'refuses an editor who names a bed of an unshared location as the %s',
      async (side) => {
        const open = garden.addBed(garden.shared);
        const hidden = garden.addBed(garden.unshared);
        const crop = garden.addMovedCrop([hidden, open], [MOVE_DAY]);
        const named = side === 'origin' ? [hidden, open] : [open, hidden];

        expectNotFoundNaming(
          await refusalOf(workOn(crop, MOVE_DAY, named), garden.editor),
          hidden.id,
          [open.id]
        );
      }
    );

    it('does not hide from an editor a bed of their own that they name', async () => {
      const bed = garden.addBed(garden.shared);
      const own = garden.addBed(garden.editorsOwn);
      const crop = garden.addCrop(bed);

      await expect(
        garden.gardenAccess.openWorkedCrop(
          workOn(crop, AFTER_THE_MOVE, [own, bed]),
          garden.editor.id
        )
      ).resolves.toMatchObject({ bedId: bed.id });
    });

    it('refuses a day without a bed only after the crop is open', async () => {
      const crop = garden.addCrop(garden.addBed(garden.shared));

      for (const user of [garden.owner, garden.editor]) {
        const refusal = await refusalOf(workOn(crop, BEFORE_SOWING), user);

        expect(refusal).toBeInstanceOf(InvalidArgumentException);
        expect((refusal as InvalidArgumentException).errors).toHaveProperty(
          'date'
        );
      }
    });

    it('does not exist for an editor on a day when the crop stood in an unshared location', async () => {
      const [before, now] = [
        garden.addBed(garden.unshared),
        garden.addBed(garden.shared)
      ];
      const crop = garden.addMovedCrop([before, now], [MOVE_DAY]);

      expectNotFoundNaming(
        await refusalOf(workOn(crop, SOWN_BEFORE_THE_MOVE), garden.editor),
        crop.id,
        [before.id]
      );
      await expect(
        garden.gardenAccess.openWorkedCrop(
          workOn(crop, AFTER_THE_MOVE),
          garden.editor.id
        )
      ).resolves.toMatchObject({ bedId: now.id });
    });
  });

  describe('work on a set of crops', () => {
    const MOVE_DAY = '2026-05-01';
    const BEFORE_THE_MOVE = '2026-04-01';
    const AFTER_THE_MOVE = '2026-06-01';
    const BEFORE_SOWING = '2026-01-01';

    const openOn = (
      crops: readonly PlantInstance[],
      user: UserSessionInfo,
      day = AFTER_THE_MOVE
    ): Promise<PlantInstance[]> =>
      garden.gardenAccess.openWorkedCrops(
        crops.map(({ id }) => id),
        CalendarDate.parse(day, 'date'),
        user.id
      );

    const idsOf = (crops: readonly PlantInstance[]): string[] =>
      crops.map(({ id }) => id);

    const refusedIndexes = async (
      opening: Promise<unknown>
    ): Promise<string[]> => {
      const refusal: unknown = await opening.then(
        () => undefined,
        (error: unknown) => error
      );
      expect(refusal).toBeInstanceOf(DomainNotFoundException);

      return Object.keys((refusal as DomainNotFoundException).errors ?? {});
    };

    it('opens crops in any status and in a deleted bed, in the order sent', async () => {
      const removed = garden.addCrop(
        garden.addBed(garden.shared),
        PlantInstanceMother.ending(CropEndReason.HARVESTED)
      );
      const inDeletedBed = garden.addCrop(garden.addDeletedBed(garden.shared));
      const growing = garden.addCrop(garden.addBed(garden.shared));
      const crops = [growing, removed, inDeletedBed];

      for (const user of [garden.owner, garden.editor]) {
        expect(idsOf(await openOn(crops, user))).toEqual(idsOf(crops));
        expect(idsOf(await openOn(crops.toReversed(), user))).toEqual(
          idsOf(crops.toReversed())
        );
      }
    });

    it('opens for its owner the crops of a bed without location and of one no longer stored', async () => {
      const crops = [
        garden.addCrop(garden.addBed(garden.shared, { locationId: null })),
        garden.addCrop(garden.addBed(garden.shared), { bedId: randomBedId() })
      ];

      expect(idsOf(await openOn(crops, garden.owner))).toEqual(idsOf(crops));
      expect(await refusedIndexes(openOn(crops, garden.editor))).toEqual([
        'plantInstanceIds.0',
        'plantInstanceIds.1'
      ]);
    });

    it('names together the missing crops, the closed ones and those whose bed that day is closed', async () => {
      const [open, closed] = [
        garden.addBed(garden.shared),
        garden.addBed(garden.unshared)
      ];
      const crops = [
        garden.addCrop(open),
        PlantInstanceMother.create(),
        garden.addCrop(closed),
        garden.addMovedCrop([closed, open], [MOVE_DAY]),
        garden.addMovedCrop([open, closed], [MOVE_DAY]),
        garden.addCrop(open)
      ];

      expect(
        await refusedIndexes(openOn(crops, garden.editor, BEFORE_THE_MOVE))
      ).toEqual([
        'plantInstanceIds.1',
        'plantInstanceIds.2',
        'plantInstanceIds.3',
        'plantInstanceIds.4'
      ]);
      expect(
        await refusedIndexes(openOn(crops, garden.owner, BEFORE_THE_MOVE))
      ).toEqual(['plantInstanceIds.1']);
    });

    it('tells a closed crop and a missing one in the same words', async () => {
      const closed = garden.addCrop(garden.addBed(garden.unshared));
      const missing = PlantInstanceMother.create();
      const reasonFor = async (crop: PlantInstance): Promise<unknown> => {
        const refusal: unknown = await openOn([crop], garden.editor).catch(
          (error: unknown) => error
        );
        const { message, errors } = refusal as DomainNotFoundException;

        return { message: message.replace(crop.id, 'id'), errors };
      };

      expect(await reasonFor(closed)).toEqual(await reasonFor(missing));
    });

    it('opens nothing for a stranger or for a former editor', async () => {
      const crops = [garden.addCrop(garden.addBed(garden.shared))];

      expect(await refusedIndexes(openOn(crops, garden.stranger))).toEqual([
        'plantInstanceIds.0'
      ]);
      await garden.endAccess();
      expect(await refusedIndexes(openOn(crops, garden.editor))).toEqual([
        'plantInstanceIds.0'
      ]);
    });

    it('does not refuse an open crop for a day when it was in no bed', async () => {
      const crops = [garden.addCrop(garden.addBed(garden.shared))];

      for (const user of [garden.owner, garden.editor]) {
        expect(idsOf(await openOn(crops, user, BEFORE_SOWING))).toEqual(
          idsOf(crops)
        );
      }
    });
  });
});
