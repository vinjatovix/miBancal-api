import type { BedId } from '../../../../../../src/Contexts/Agro/Beds/domain/BedId.js';
import type { Bed } from '../../../../../../src/Contexts/Agro/Beds/domain/entities/Bed.js';
import {
  type CropHistoryEntry,
  type CropHistoryQuery,
  ListCropHistory
} from '../../../../../../src/Contexts/Agro/PlantInstances/application/useCases/index.js';
import type { PlantInstance } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/entities/PlantInstance.js';
import {
  CropEndReason,
  CropGrowthStatus,
  type PlantInstanceProps
} from '../../../../../../src/Contexts/Agro/PlantInstances/domain/entities/types/index.js';
import { createHoleId } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/HoleId.js';
import { randomSeedLotId } from '../../../../../../src/Contexts/Agro/SeedLots/domain/SeedLotId.js';
import {
  createUserId,
  randomUserId
} from '../../../../../../src/Contexts/Auth/domain/UserId.js';
import { Coordinates } from '../../../../../../src/shared/domain/value-objects/index.js';
import { random } from '../../../../shared/fixtures/random.js';
import { BedRepositoryMock } from '../../../Beds/__mocks__/BedRepositoryMock.js';
import { BedFactory } from '../../../Beds/domain/mothers/BedFactory.js';
import { gardenAccessOver } from '../../../LocationSharing/fixtures/gardenAccess.js';
import { SharedGarden } from '../../../LocationSharing/fixtures/SharedGarden.js';
import { PlantInstanceRepositoryMock } from '../../__mocks__/PlantInstanceRepositoryMock.js';
import { PlantRotationTraitsReaderMock } from '../../__mocks__/PlantRotationTraitsReaderMock.js';
import { PlantInstanceMother } from '../../domain/mothers/PlantInstanceMother.js';

describe('ListCropHistory', () => {
  const userId = randomUserId();
  let beds: BedRepositoryMock;
  let crops: PlantInstanceRepositoryMock;
  let plants: PlantRotationTraitsReaderMock;
  let useCase: ListCropHistory;

  beforeEach(() => {
    beds = new BedRepositoryMock();
    crops = new PlantInstanceRepositoryMock();
    plants = new PlantRotationTraitsReaderMock();
    useCase = new ListCropHistory({
      gardenAccess: gardenAccessOver({ bedRepository: beds }),
      plantInstanceRepository: crops,
      plantRotationTraitsReader: plants
    });
  });

  const ownedBed = (): BedId => {
    const bed = BedFactory.create({ userId });
    beds.addToStorage(bed);
    return bed.id;
  };

  const stored = (crop: PlantInstance): PlantInstance => {
    crops.addToStorage(crop);
    return crop;
  };

  const ended = (
    reason: CropEndReason,
    bedId: BedId,
    sownAt: string,
    endedAt?: string,
    overrides: Partial<PlantInstanceProps> = {}
  ): PlantInstance =>
    stored(
      PlantInstanceMother.removedWith(reason, endedAt, {
        userId,
        bedId,
        sownAt: PlantInstanceMother.sownOn(sownAt),
        ...overrides
      })
    );

  const harvested = (
    bedId: BedId,
    sownAt: string,
    endedAt: string,
    overrides: Partial<PlantInstanceProps> = {}
  ): PlantInstance =>
    ended(CropEndReason.HARVESTED, bedId, sownAt, endedAt, overrides);

  const query = (
    bedIds: readonly string[],
    extra: Partial<CropHistoryQuery> = {}
  ): CropHistoryQuery => ({
    bedIds,
    order: 'desc',
    pagination: { page: 1, limit: 25 },
    ...extra
  });

  const listedIds = async (q: CropHistoryQuery): Promise<string[]> =>
    (await useCase.execute(q, userId)).data.map(
      (entry) => entry.plantInstanceId
    );

  describe('the beds it reads', () => {
    it('answers an empty page without reading crops when no bed is the user’s', async () => {
      const foreign = BedFactory.create();
      beds.addToStorage(foreign);

      const page = await useCase.execute(query([foreign.id]), userId);

      expect(page).toEqual({
        data: [],
        pagination: { page: 1, limit: 25, totalPages: 0, totalItems: 0 }
      });
      expect(crops.endedStaySourcesQueries).toEqual([]);
    });

    it('asks only for the user’s active beds', async () => {
      const bedId = ownedBed();
      const foreign = BedFactory.create();
      const deletedBed = BedFactory.create({
        userId,
        deleted: true,
        deletedAt: new Date()
      });
      beds.addToStorage(foreign);
      beds.addToStorage(deletedBed);

      await useCase.execute(query([bedId, foreign.id, deletedBed.id]), userId);

      expect(crops.endedStaySourcesQueries.map((q) => q.bedIds)).toEqual([
        [bedId]
      ]);
    });

    it.each([
      [undefined, []],
      [[CropEndReason.HARVESTED], []],
      [[CropEndReason.DEAD, CropEndReason.MISTAKE], [CropEndReason.MISTAKE]],
      [
        [CropEndReason.NOT_GERMINATED, CropEndReason.THINNED],
        [CropEndReason.NOT_GERMINATED, CropEndReason.THINNED]
      ]
    ])(
      'asks for presence-only ends only when they are named (%p)',
      async (endReasons, includedPresenceEndReasons) => {
        const bedId = ownedBed();

        await useCase.execute(
          query([bedId], {
            ...(endReasons && { endReasons }),
            occupiedOn: { lte: '2026-12-31' }
          }),
          userId
        );

        expect(crops.endedStaySourcesQueries).toEqual([
          {
            userId,
            bedIds: [bedId],
            sharedBeds: [],
            includedPresenceEndReasons,
            enteredNotAfter: '2026-12-31'
          }
        ]);
      }
    );
  });

  describe('the filters', () => {
    it('keeps the stays that occupied the bed on a day of the range, bounds included', async () => {
      const bedId = ownedBed();
      ended(CropEndReason.HARVESTED, bedId, '2025-03-01', '2025-07-30');
      const inside = harvested(bedId, '2026-04-01', '2026-09-15');
      const overlapping = harvested(bedId, '2025-11-01', '2026-01-01');
      harvested(bedId, '2025-10-01', '2025-12-31');
      const startsOnTheLastDay = harvested(bedId, '2026-12-31', '2026-12-31');

      const ids = await listedIds(
        query([bedId], {
          occupiedOn: { gte: '2026-01-01', lte: '2026-12-31' }
        })
      );

      expect(ids).toEqual([startsOnTheLastDay.id, inside.id, overlapping.id]);
    });

    it('leaves out a stay that entered the bed after the range although the crop was sown within it', async () => {
      const bedA = ownedBed();
      const bedB = ownedBed();
      stored(
        PlantInstanceMother.withTransplants([bedA, bedB], ['2026-07-01'], {
          userId,
          sownAt: PlantInstanceMother.sownOn('2026-03-01'),
          ...PlantInstanceMother.ending(CropEndReason.HARVESTED, '2026-08-20')
        })
      );

      await expect(
        listedIds(query([bedB], { occupiedOn: { lte: '2026-06-30' } }))
      ).resolves.toEqual([]);
    });

    it('leaves out mistakes and keeps crops removed before end reasons existed by default', async () => {
      const bedId = ownedBed();
      ended(CropEndReason.MISTAKE, bedId, '2026-03-01');
      const legacy = stored(
        PlantInstanceMother.legacyRemoved({ userId, bedId })
      );

      await expect(listedIds(query([bedId]))).resolves.toEqual([legacy.id]);
    });

    it.each([undefined, [CropEndReason.HANDED_OVER]])(
      'lists a crop handed over to another person when the reasons asked for are %p',
      async (endReasons) => {
        const bedId = ownedBed();
        const given = stored(
          PlantInstanceMother.removedWith(
            CropEndReason.HANDED_OVER,
            '2026-05-12',
            { userId, bedId }
          )
        );
        ended(CropEndReason.MISTAKE, bedId, '2026-03-01');

        const { data } = await useCase.execute(
          query([bedId], { ...(endReasons && { endReasons }) }),
          userId
        );

        expect(data).toEqual([
          expect.objectContaining({
            plantInstanceId: given.id,
            endedAt: '2026-05-12',
            endReason: CropEndReason.HANDED_OVER,
            growthStatus: given.growthStatus
          })
        ]);
      }
    );

    it('returns mistakes when they are asked for', async () => {
      const bedId = ownedBed();
      const mistaken = ended(CropEndReason.MISTAKE, bedId, '2026-03-01');
      harvested(bedId, '2026-03-01', '2026-09-15');

      await expect(
        listedIds(query([bedId], { endReasons: [CropEndReason.MISTAKE] }))
      ).resolves.toEqual([mistaken.id]);
    });
  });

  describe('the order', () => {
    const seedSameEnd = (bedId: BedId) => {
      const lateEntry = harvested(bedId, '2026-04-01', '2026-09-15');
      const earlyEntry = harvested(bedId, '2026-03-01', '2026-09-15');
      const earlierEnd = harvested(bedId, '2026-03-01', '2026-08-01');
      const twinA = harvested(bedId, '2026-02-01', '2026-07-01');
      const twinB = harvested(bedId, '2026-02-01', '2026-07-01');
      const [first, second] = [twinA.id, twinB.id].sort((a, b) =>
        a.localeCompare(b)
      );

      return { lateEntry, earlyEntry, earlierEnd, first, second };
    };

    it('lists the most recent end first, then the latest entry, then by crop id', async () => {
      const bedId = ownedBed();
      const { lateEntry, earlyEntry, earlierEnd, first, second } =
        seedSameEnd(bedId);

      await expect(listedIds(query([bedId]))).resolves.toEqual([
        lateEntry.id,
        earlyEntry.id,
        earlierEnd.id,
        first,
        second
      ]);
    });

    it('lists the earliest end first in ascending order, crop id still ascending', async () => {
      const bedId = ownedBed();
      const { lateEntry, earlyEntry, earlierEnd, first, second } =
        seedSameEnd(bedId);

      await expect(
        listedIds(query([bedId], { order: 'asc' }))
      ).resolves.toEqual([
        first,
        second,
        earlierEnd.id,
        earlyEntry.id,
        lateEntry.id
      ]);
    });

    it('returns every stay exactly once across the pages', async () => {
      const bedId = ownedBed();
      const all = Array.from({ length: 7 }, (_unused, index) =>
        harvested(bedId, '2026-03-01', `2026-09-${String(10 + (index % 3))}`)
      );
      const pageOf = (page: number) =>
        listedIds(query([bedId], { pagination: { page, limit: 3 } }));

      const pages = [await pageOf(1), await pageOf(2), await pageOf(3)];
      const result = await useCase.execute(
        query([bedId], { pagination: { page: 3, limit: 3 } }),
        userId
      );

      expect(pages.map((ids) => ids.length)).toEqual([3, 3, 1]);
      expect(new Set(pages.flat())).toEqual(new Set(all.map(({ id }) => id)));
      expect(result.pagination).toEqual({
        page: 3,
        limit: 3,
        totalPages: 3,
        totalItems: 7
      });
    });
  });

  describe('the entries', () => {
    it('reads the catalogue once with the plant ids of the page only', async () => {
      const bedId = ownedBed();
      const listed = harvested(bedId, '2026-03-01', '2026-09-15');
      harvested(bedId, '2026-03-01', '2026-06-01');

      await useCase.execute(
        query([bedId], { pagination: { page: 1, limit: 1 } }),
        userId
      );

      expect(plants.receivedIds).toEqual([[listed.plantId]]);
    });

    it('maps a harvested stay with the plant traits', async () => {
      const bedId = ownedBed();
      const crop = harvested(bedId, '2026-03-10', '2026-09-15', {
        position: new Coordinates(20, 30)
      });
      plants.given({
        id: crop.plantId,
        familyId: 'f3a1b2c4-0000-4000-8000-000000000001',
        genus: 'Solanum',
        spacingCm: { min: 40, max: 60 }
      });

      const { data } = await useCase.execute(query([bedId]), userId);

      expect(data).toStrictEqual<CropHistoryEntry[]>([
        {
          plantInstanceId: crop.id,
          bedId,
          plantId: crop.plantId,
          familyId: 'f3a1b2c4-0000-4000-8000-000000000001',
          genus: 'Solanum',
          spacingCm: { min: 40, max: 60 },
          position: { x: 20, y: 30 },
          sownAt: '2026-03-10',
          enteredAt: '2026-03-10',
          endedAt: '2026-09-15',
          removedAt: PlantInstanceMother.DEFAULT_REMOVED_AT,
          endReason: CropEndReason.HARVESTED,
          growthStatus: CropGrowthStatus.HARVESTED
        }
      ]);
    });

    it('names the seed lot and the hole of a crop sown from a lot', async () => {
      const bedId = ownedBed();
      const seedLotId = randomSeedLotId();
      const holeId = createHoleId(random.uuid());
      harvested(bedId, '2026-03-10', '2026-09-15', { seedLotId, holeId });

      const [entry] = (await useCase.execute(query([bedId]), userId)).data;

      expect(entry).toMatchObject({ seedLotId, holeId });
    });

    it('still lists a stay whose plant is missing from the catalogue, without its traits', async () => {
      const bedId = ownedBed();
      harvested(bedId, '2026-03-10', '2026-09-15');

      const [entry] = (await useCase.execute(query([bedId]), userId)).data;

      expect(entry).toBeDefined();
      expect(entry).not.toHaveProperty('familyId');
      expect(entry).not.toHaveProperty('genus');
      expect(entry).not.toHaveProperty('spacingCm');
    });
  });

  describe('crops that moved between beds', () => {
    const movedThrough = (
      bedChain: BedId[],
      days: string[],
      overrides: Partial<PlantInstanceProps> = {}
    ): PlantInstance =>
      stored(
        PlantInstanceMother.withTransplants(bedChain, days, {
          userId,
          sownAt: PlantInstanceMother.sownOn('2026-03-01'),
          ...overrides
        })
      );

    it('lists only the stays in the beds asked for', async () => {
      const bedA = ownedBed();
      const bedB = ownedBed();
      const crop = movedThrough([bedA, bedB], ['2026-04-15'], {
        ...PlantInstanceMother.ending(CropEndReason.HARVESTED, '2026-08-20')
      });

      const { data } = await useCase.execute(query([bedA]), userId);

      expect(
        data.map(({ plantInstanceId, bedId }) => [plantInstanceId, bedId])
      ).toEqual([[crop.id, bedA]]);
    });

    it('lists each stay of a crop that came back to a bed as its own entry', async () => {
      const bedA = ownedBed();
      const bedB = ownedBed();
      movedThrough([bedA, bedB, bedA], ['2026-04-01', '2026-05-01'], {
        ...PlantInstanceMother.ending(CropEndReason.HARVESTED, '2026-08-20')
      });

      const { data } = await useCase.execute(query([bedA, bedB]), userId);

      expect(
        data.map(({ bedId, enteredAt, endedAt }) => [bedId, enteredAt, endedAt])
      ).toEqual([
        [bedA, '2026-05-01', '2026-08-20'],
        [bedB, '2026-04-01', '2026-05-01'],
        [bedA, '2026-03-01', '2026-04-01']
      ]);
    });

    it('returns only transplant stays, never those of a crop removed by mistake, when asked for transplants', async () => {
      const bedA = ownedBed();
      const bedB = ownedBed();
      const growingOn = movedThrough([bedA, bedB], ['2026-04-15']);
      movedThrough([bedA, bedB], ['2026-04-15'], {
        ...PlantInstanceMother.ending(CropEndReason.MISTAKE)
      });
      harvested(bedA, '2026-03-01', '2026-09-15');

      const { data } = await useCase.execute(
        query([bedA, bedB], { endReasons: ['transplanted'] }),
        userId
      );

      expect(
        data.map(({ plantInstanceId, endReason }) => [
          plantInstanceId,
          endReason
        ])
      ).toEqual([[growingOn.id, 'transplanted']]);
    });

    it('gives a stay left by a crop still growing elsewhere its current growth status', async () => {
      const bedA = ownedBed();
      const bedB = ownedBed();
      movedThrough([bedA, bedB], ['2026-04-15'], {
        growthStatus: CropGrowthStatus.GROWING
      });

      const [entry] = (await useCase.execute(query([bedA]), userId)).data;

      expect(entry?.growthStatus).toBe(CropGrowthStatus.GROWING);
      expect(entry).not.toHaveProperty('removedAt');
      expect(entry).not.toHaveProperty('position');
    });
  });

  describe('in shared beds', () => {
    let garden: SharedGarden;

    beforeEach(() => {
      garden = new SharedGarden();
      useCase = new ListCropHistory({
        ...garden,
        plantRotationTraitsReader: plants
      });
    });

    const pastCropIn = (bed: Bed): PlantInstance => {
      const crop = PlantInstanceMother.removedWith(
        CropEndReason.HARVESTED,
        '2026-06-01',
        {
          userId: createUserId(bed.userId),
          bedId: bed.id,
          sownAt: PlantInstanceMother.sownOn('2026-03-01')
        }
      );
      garden.plantInstanceRepository.addToStorage(crop);

      return crop;
    };

    const stayIdsFor = async (
      user: { id: string },
      beds: Bed[]
    ): Promise<string[]> =>
      (await useCase.execute(query(beds.map(({ id }) => id)), user.id)).data
        .map(({ plantInstanceId }) => plantInstanceId)
        .sort((a, b) => a.localeCompare(b));

    it('lists the stays of own and shared beds with one read of crops', async () => {
      const sharedBed = garden.addBed(garden.shared);
      const ownBed = garden.addBed(garden.editorsOwn);
      const privateBed = garden.addBed(garden.unshared);
      const expected = [pastCropIn(sharedBed), pastCropIn(ownBed)]
        .map(({ id }) => id)
        .sort((a, b) => a.localeCompare(b));
      pastCropIn(privateBed);

      const ids = await stayIdsFor(garden.editor, [
        sharedBed,
        ownBed,
        privateBed
      ]);

      expect(ids).toEqual(expected);
      expect(garden.plantInstanceRepository.endedStaySourcesQueries).toEqual([
        expect.objectContaining({
          userId: garden.editor.id,
          bedIds: [ownBed.id],
          sharedBeds: [{ ownerId: garden.owner.id, bedIds: [sharedBed.id] }]
        })
      ]);
    });

    it('lists nothing for a stranger or once the access has ended', async () => {
      const bed = garden.addBed(garden.shared);
      pastCropIn(bed);

      await expect(stayIdsFor(garden.stranger, [bed])).resolves.toEqual([]);
      await garden.endAccess();
      await expect(stayIdsFor(garden.editor, [bed])).resolves.toEqual([]);
    });
  });
});
