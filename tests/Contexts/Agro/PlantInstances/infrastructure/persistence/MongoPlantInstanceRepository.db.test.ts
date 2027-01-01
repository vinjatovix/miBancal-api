import { randomUUID } from 'node:crypto';

import { asClass } from 'awilix';
import { Collection, type Db } from 'mongodb';
import { up } from '../../../../../../migrations/scripts/20261005140000-create-plant-instances-collection.js';
import { up as moveToSowingDays } from '../../../../../../migrations/scripts/20261124120000-plant-instances-sown-at.js';
import { up as indexTransplantSources } from '../../../../../../migrations/scripts/20261206120000-plant-instances-transplant-source-index.js';
import { up as dropBedFirstIndex } from '../../../../../../migrations/scripts/20261206130000-plant-instances-drop-bed-active-index.js';
import {
  type BedId,
  randomBedId
} from '../../../../../../src/Contexts/Agro/Beds/domain/BedId.js';
import type { PlantInstance } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/entities/PlantInstance.js';
import {
  CropEndReason,
  CropGrowthStatus,
  PlantInstanceLifecycleStatus
} from '../../../../../../src/Contexts/Agro/PlantInstances/domain/entities/types/index.js';
import { randomPlantInstanceId } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/PlantInstanceId.js';
import type { PlantInstanceRepository } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/repositories/interfaces/PlantInstanceRepository.js';
import { MongoPlantInstanceRepository } from '../../../../../../src/Contexts/Agro/PlantInstances/infrastructure/persistence/MongoPlantInstanceRepository.js';
import type { MongoPlantInstanceDocument } from '../../../../../../src/Contexts/Agro/PlantInstances/infrastructure/persistence/types/MongoPlantInstanceDocument.js';
import { randomSeedLotId } from '../../../../../../src/Contexts/Agro/SeedLots/domain/SeedLotId.js';
import { randomUserId } from '../../../../../../src/Contexts/Auth/domain/UserId.js';
import type { UnitOfWork } from '../../../../../../src/Contexts/shared/application/interfaces/index.js';
import { DomainConflictException } from '../../../../../../src/Contexts/shared/domain/errors/index.js';
import { toMongoId } from '../../../../../../src/Contexts/shared/infrastructure/persistence/mongo/MongoId.js';
import {
  CalendarDate,
  Coordinates
} from '../../../../../../src/shared/domain/value-objects/index.js';
import {
  createDbTestContext,
  type DbTestContext
} from '../../../../../shared/infrastructure/persistence/mongo/dbTestContext.js';
import {
  executionOfTheOnlyFind,
  planOfTheOnlyFind
} from '../../../../../shared/infrastructure/persistence/mongo/queryPlan.js';
import { PlantInstanceMother } from '../../domain/mothers/PlantInstanceMother.js';

let context: DbTestContext;
let repository: PlantInstanceRepository;
let db: Db;

const storedRecord = async (
  crop: PlantInstance
): Promise<Record<string, unknown>> => {
  const doc = await db
    .collection<MongoPlantInstanceDocument>('plant_instances')
    .findOne({ _id: toMongoId(crop.id) });

  expect(doc).not.toBeNull();
  return doc as unknown as Record<string, unknown>;
};

const EDITED_AT = new Date('2026-06-15T15:00:00.000Z');

const writeChange = async (
  crop: PlantInstance,
  change: Parameters<PlantInstance['updateDetails']>[0]
): Promise<Record<string, unknown>> => {
  const current = crop.toPrimitives();
  crop.updateDetails(change, 'editor', EDITED_AT);
  crop.syncVersion(
    await repository.updateWithDiff(current, crop.toPrimitives())
  );

  return storedRecord(crop);
};

describe('MongoPlantInstanceRepository (integration)', () => {
  beforeAll(async () => {
    context = await createDbTestContext({
      plantInstanceRepository: asClass(MongoPlantInstanceRepository).singleton()
    });
    db = context.db;

    await up(db);
    await moveToSowingDays(db);
    await indexTransplantSources(db);
    await dropBedFirstIndex(db);

    repository = context.container.resolve<PlantInstanceRepository>(
      'plantInstanceRepository'
    );
  });

  beforeEach(async () => {
    await context.reset();
  });

  afterAll(async () => {
    await context.close();
  });

  it('saves and finds an owned plant instance by id', async () => {
    const crop = PlantInstanceMother.create();

    await repository.save(crop);

    const found = await repository.findOwnedById(crop.id, crop.userId);

    expect(found).not.toBeNull();
    expect(found?.id).toBe(crop.id);
    expect(found?.userId).toBe(crop.userId);
    expect(found?.bedId).toBe(crop.bedId);
    expect(found?.plantId).toBe(crop.plantId);
  });

  it('persists and retrieves a positionless crop without position field in raw Mongo document', async () => {
    const crop = PlantInstanceMother.create({ position: undefined });

    await repository.save(crop);

    const rawDoc = await db
      .collection<MongoPlantInstanceDocument>('plant_instances')
      .findOne({ _id: toMongoId(crop.id) });

    expect(rawDoc).not.toBeNull();
    expect('position' in (rawDoc ?? {})).toBe(false);
    expect(rawDoc?.position).toBeUndefined();

    const retrieved = await repository.findOwnedById(crop.id, crop.userId);
    expect(retrieved?.position).toBeUndefined();
  });

  it('rejects saving a crop whose id is already taken and keeps the original', async () => {
    const original = PlantInstanceMother.create();
    await repository.save(original);
    const intruder = PlantInstanceMother.create({ id: original.id });

    await expect(repository.save(intruder)).rejects.toBeInstanceOf(
      DomainConflictException
    );

    const stored = await repository.findOwnedById(original.id, original.userId);
    expect(stored?.bedId).toBe(original.bedId);
  });

  it('returns active crops for a bed', async () => {
    const userId = randomUserId();
    const bedId = randomBedId();
    const crop1 = PlantInstanceMother.create({ userId, bedId });
    const crop2 = PlantInstanceMother.create({ userId, bedId });
    await repository.save(crop1);
    await repository.save(crop2);

    const crops = await repository.findActiveByBedId(bedId, userId);

    expect(crops).toHaveLength(2);
  });

  it('batch finds active crops across multiple bed ids', async () => {
    const userId = randomUserId();
    const bed1 = randomBedId();
    const bed2 = randomBedId();
    const crop1 = PlantInstanceMother.create({ userId, bedId: bed1 });
    const crop2 = PlantInstanceMother.create({ userId, bedId: bed2 });
    await repository.save(crop1);
    await repository.save(crop2);

    const crops = await repository.findActiveByBedIds([bed1, bed2], userId);

    expect(crops.map((c) => c.id).sort((a, b) => a.localeCompare(b))).toEqual(
      [crop1.id, crop2.id].sort((a, b) => a.localeCompare(b))
    );
  });

  it('reads only the id and bed of active crops, earliest sown first', async () => {
    const userId = randomUserId();
    const bedId = randomBedId();
    const newer = PlantInstanceMother.create({
      userId,
      bedId,
      sownAt: PlantInstanceMother.sownOn('2026-05-02')
    });
    const older = PlantInstanceMother.create({
      userId,
      bedId,
      sownAt: PlantInstanceMother.sownOn('2026-05-01')
    });
    await repository.save(newer);
    await repository.save(older);

    const refs = await repository.findActiveRefsByBedIds([bedId], userId);

    expect(refs).toEqual([
      { id: older.id, bedId },
      { id: newer.id, bedId }
    ]);
  });

  describe('findActiveOutlinesByBedIds', () => {
    const saveAll = async (crops: readonly PlantInstance[]): Promise<void> => {
      for (const crop of crops) {
        await repository.save(crop);
      }
    };

    it('reads only the active crops of the given beds and owner', async () => {
      const userId = randomUserId();
      const bedId = randomBedId();
      const kept = PlantInstanceMother.create({ userId, bedId });
      const removed = PlantInstanceMother.create({
        userId,
        bedId,
        instanceStatus: PlantInstanceLifecycleStatus.REMOVED,
        removedAt: new Date()
      });
      const otherBed = PlantInstanceMother.create({ userId });
      const otherOwner = PlantInstanceMother.create({ bedId });
      await saveAll([kept, removed, otherBed, otherOwner]);

      const outlines = await repository.findActiveOutlinesByBedIds(
        [bedId],
        userId
      );

      expect(outlines.map((outline) => outline.id)).toEqual([kept.id]);
    });

    it('reads crops in every growth status', async () => {
      const userId = randomUserId();
      const bedId = randomBedId();
      const crops = Object.values(CropGrowthStatus).map((growthStatus) =>
        PlantInstanceMother.withGrowthStatus(growthStatus, { userId, bedId })
      );
      await saveAll(crops);

      const outlines = await repository.findActiveOutlinesByBedIds(
        [bedId],
        userId
      );

      const statuses = outlines.map((outline) => outline.growthStatus);
      expect(statuses).toHaveLength(Object.values(CropGrowthStatus).length);
      expect(statuses).toEqual(
        expect.arrayContaining(Object.values(CropGrowthStatus))
      );
    });

    it('reads only what drawing needs', async () => {
      const crop = PlantInstanceMother.atPosition(12, 34, {
        growthStatus: CropGrowthStatus.GROWING,
        version: 3
      });
      await repository.save(crop);

      const [outline] = await repository.findActiveOutlinesByBedIds(
        [crop.bedId],
        crop.userId
      );

      expect(outline).toStrictEqual({
        id: crop.id,
        bedId: crop.bedId,
        plantId: crop.plantId,
        position: { x: 12, y: 34 },
        growthStatus: CropGrowthStatus.GROWING,
        version: 3,
        sownAt: PlantInstanceMother.DEFAULT_SOWN_AT
      });
    });

    it('reads the planting day of a bought seedling', async () => {
      const crop = PlantInstanceMother.boughtSeedling({
        sownAt: '2026-03-01',
        plantedAt: '2026-04-02'
      });
      await repository.save(crop);

      const [outline] = await repository.findActiveOutlinesByBedIds(
        [crop.bedId],
        crop.userId
      );

      expect(outline).toStrictEqual({
        id: crop.id,
        bedId: crop.bedId,
        plantId: crop.plantId,
        position: { x: 50, y: 50 },
        growthStatus: crop.growthStatus,
        version: 0,
        sownAt: '2026-03-01',
        boughtSeedlingPlantedAt: '2026-04-02'
      });
    });

    it('reads the day a crop arrived from another owner', async () => {
      const crop = PlantInstanceMother.arrived({
        sownAt: '2026-03-01',
        arrivedAt: '2026-05-12',
        sownAtEstimated: true
      });
      await repository.save(crop);

      const [outline] = await repository.findActiveOutlinesByBedIds(
        [crop.bedId],
        crop.userId
      );

      expect(outline).toStrictEqual({
        id: crop.id,
        bedId: crop.bedId,
        plantId: crop.plantId,
        position: { x: 50, y: 50 },
        growthStatus: crop.growthStatus,
        version: 0,
        sownAt: '2026-03-01',
        arrivedAt: '2026-05-12'
      });
    });

    it('reads the latest transplant day of a transplanted crop', async () => {
      const bedId = randomBedId();
      const crop = PlantInstanceMother.transplantedOn(
        ['2026-04-15', '2026-05-20'],
        { bedId, sownAt: PlantInstanceMother.sownOn('2026-03-10') }
      );
      await repository.save(crop);

      const [outline] = await repository.findActiveOutlinesByBedIds(
        [bedId],
        crop.userId
      );

      expect(outline).toStrictEqual({
        id: crop.id,
        bedId,
        plantId: crop.plantId,
        position: { x: 50, y: 50 },
        growthStatus: crop.growthStatus,
        version: 0,
        sownAt: '2026-03-10',
        transplantedAt: '2026-05-20'
      });
    });

    it('reads the seed lot and sowing hole of a sown crop', async () => {
      const crop = PlantInstanceMother.sownFromLot();
      await repository.save(crop);

      const [outline] = await repository.findActiveOutlinesByBedIds(
        [crop.bedId],
        crop.userId
      );

      expect(outline).toStrictEqual({
        id: crop.id,
        bedId: crop.bedId,
        plantId: crop.plantId,
        position: { x: 50, y: 50 },
        growthStatus: crop.growthStatus,
        version: 0,
        sownAt: PlantInstanceMother.DEFAULT_SOWN_AT,
        seedLotId: crop.seedLotId,
        holeId: crop.holeId
      });
    });

    it('leaves the seed lot or the sowing hole out of a crop without it', async () => {
      const userId = randomUserId();
      const bedId = randomBedId();
      const withoutHole = PlantInstanceMother.sownFromLot({
        userId,
        bedId,
        holeId: undefined
      });
      const withoutLot = PlantInstanceMother.sownFromLot({
        userId,
        bedId,
        seedLotId: undefined
      });
      await saveAll([withoutHole, withoutLot]);

      const outlines = await repository.findActiveOutlinesByBedIds(
        [bedId],
        userId
      );

      const byId = new Map(outlines.map((outline) => [outline.id, outline]));
      expect(byId.get(withoutHole.id)).toHaveProperty(
        'seedLotId',
        withoutHole.seedLotId
      );
      expect(byId.get(withoutHole.id)).not.toHaveProperty('holeId');
      expect(byId.get(withoutLot.id)).toHaveProperty(
        'holeId',
        withoutLot.holeId
      );
      expect(byId.get(withoutLot.id)).not.toHaveProperty('seedLotId');
    });

    it('leaves the position out of a crop without one', async () => {
      const crop = PlantInstanceMother.create({ position: undefined });
      await repository.save(crop);

      const [outline] = await repository.findActiveOutlinesByBedIds(
        [crop.bedId],
        crop.userId
      );

      expect(outline).not.toHaveProperty('position');
    });

    it('lists the earliest sown first, crop id breaking ties', async () => {
      const userId = randomUserId();
      const bedId = randomBedId();
      const later = PlantInstanceMother.create({
        userId,
        bedId,
        sownAt: PlantInstanceMother.sownOn('2026-05-02')
      });
      const sameDay = [0, 1].map(() =>
        PlantInstanceMother.create({
          userId,
          bedId,
          sownAt: PlantInstanceMother.sownOn('2026-05-01')
        })
      );
      await saveAll([later, ...sameDay]);

      const outlines = await repository.findActiveOutlinesByBedIds(
        [bedId],
        userId
      );

      const sameDayIds = sameDay
        .map((crop) => crop.id)
        .sort((a, b) => a.localeCompare(b));
      expect(outlines.map((outline) => outline.id)).toEqual([
        ...sameDayIds,
        later.id
      ]);
    });

    it('reads nothing when no bed is given', async () => {
      const crop = PlantInstanceMother.create();
      await repository.save(crop);

      const outlines = await repository.findActiveOutlinesByBedIds(
        [],
        crop.userId
      );

      expect(outlines).toEqual([]);
    });
  });

  it('marks all active crops in a bed as removed', async () => {
    const userId = randomUserId();
    const bedId = randomBedId();
    const crop1 = PlantInstanceMother.create({ userId, bedId });
    const crop2 = PlantInstanceMother.create({ userId, bedId });
    await repository.save(crop1);
    await repository.save(crop2);

    const removedCount = await repository.markAllInBedAsRemoved(
      bedId,
      userId,
      new Date(),
      'system'
    );

    expect(removedCount).toBe(2);

    const activeCrops = await repository.findActiveByBedId(bedId, userId);
    expect(activeCrops).toHaveLength(0);
  });

  it('lists owned active crops with pagination', async () => {
    const userId = randomUserId();
    const bedId = randomBedId();
    const crop1 = PlantInstanceMother.create({
      userId,
      bedId,
      sownAt: PlantInstanceMother.sownOn('2026-05-01')
    });
    const crop2 = PlantInstanceMother.create({
      userId,
      bedId,
      sownAt: PlantInstanceMother.sownOn('2026-05-02')
    });
    await repository.save(crop1);
    await repository.save(crop2);

    const result = await repository.listOwnedActive({
      userId,
      bedIds: [bedId],
      pagination: { page: 1, limit: 10 }
    });

    expect(result.data).toHaveLength(2);
    expect(result.pagination.totalItems).toBe(2);
  });

  it('pages through crops sown on the same day without repeating or skipping any', async () => {
    const userId = randomUserId();
    const sownAt = PlantInstanceMother.sownOn('2026-05-01');
    const crops = Array.from({ length: 5 }, () =>
      PlantInstanceMother.create({ userId, sownAt })
    );
    for (const crop of crops) {
      await repository.save(crop);
    }

    const pageIds: string[] = [];
    for (const page of [1, 2, 3]) {
      const result = await repository.listOwnedActive({
        userId,
        pagination: { page, limit: 2 }
      });
      pageIds.push(...result.data.map((c) => c.id));
    }

    expect(pageIds).toHaveLength(crops.length);
    expect([...pageIds].sort((a, b) => a.localeCompare(b))).toEqual(
      crops.map((c) => c.id).sort((a, b) => a.localeCompare(b))
    );
  });

  describe('sowing and transplant days', () => {
    it('stores the sowing day as a calendar day without the old planting key', async () => {
      const crop = PlantInstanceMother.create({
        sownAt: PlantInstanceMother.sownOn('2026-03-01')
      });

      await repository.save(crop);

      const raw = await db
        .collection<MongoPlantInstanceDocument>('plant_instances')
        .findOne({ _id: toMongoId(crop.id) });
      const found = await repository.findOwnedById(crop.id, crop.userId);
      expect(raw?.sownAt).toBe('2026-03-01');
      expect(raw).not.toHaveProperty('plantedAt');
      expect(raw).not.toHaveProperty('transplantedAt');
      expect(raw).not.toHaveProperty('transplants');
      expect(found?.sownAt.toString()).toBe('2026-03-01');
      expect(found?.transplantedAt).toBeUndefined();
    });
  });

  describe('transplanted crops', () => {
    const AT = new Date('2026-04-15T10:00:00.000Z');

    const transplant = (
      crop: PlantInstance,
      toBedId: BedId,
      day: string
    ): void => {
      crop.transplantTo(
        {
          from: { bedId: crop.bedId, locationId: randomUUID() },
          to: { bedId: toBedId, locationId: randomUUID() },
          position: new Coordinates(10, 10),
          on: CalendarDate.parse(day, 'transplantedAt')
        },
        'gardener',
        AT
      );
    };

    const rawCrop = (
      crop: PlantInstance,
      projection: Record<string, unknown>
    ): Promise<Record<string, unknown> | null> =>
      db
        .collection<MongoPlantInstanceDocument>('plant_instances')
        .findOne<Record<string, unknown>>(
          { _id: toMongoId(crop.id) },
          { projection }
        );

    it('stores the new bed and every history id as Mongo UUIDs after a move', async () => {
      const crop = PlantInstanceMother.create({
        sownAt: PlantInstanceMother.sownOn('2026-03-01')
      });
      await repository.save(crop);
      const current = crop.toPrimitives();
      const targetBedId = randomBedId();
      transplant(crop, targetBedId, '2026-04-15');

      await repository.updateWithDiff(current, crop.toPrimitives());

      const typed = await rawCrop(crop, {
        bedType: { $type: '$bedId' },
        idTypes: {
          $map: {
            input: '$transplants',
            as: 'entry',
            in: [
              { $type: '$$entry.fromBedId' },
              { $type: '$$entry.fromLocationId' },
              { $type: '$$entry.toBedId' },
              { $type: '$$entry.toLocationId' }
            ]
          }
        },
        transplantedAt: 1
      });
      expect(typed).toMatchObject({
        bedType: 'binData',
        idTypes: [['binData', 'binData', 'binData', 'binData']],
        transplantedAt: '2026-04-15'
      });
    });

    it('lists a moved crop in its new bed and no longer in the old one', async () => {
      const crop = PlantInstanceMother.create();
      const originBedId = crop.bedId;
      await repository.save(crop);
      const current = crop.toPrimitives();
      const targetBedId = randomBedId();
      transplant(crop, targetBedId, '2026-04-15');

      await repository.updateWithDiff(current, crop.toPrimitives());

      const inTarget = await repository.findActiveByBedId(
        targetBedId,
        crop.userId
      );
      const inOrigin = await repository.findActiveByBedId(
        originBedId,
        crop.userId
      );
      expect(inTarget.map((found) => found.id)).toEqual([crop.id]);
      expect(inOrigin).toEqual([]);
    });

    it('keeps the history and the transplant day across a second move', async () => {
      const crop = PlantInstanceMother.transplantedOn(['2026-04-01'], {
        sownAt: PlantInstanceMother.sownOn('2026-03-01')
      });
      await repository.save(crop);
      const current = crop.toPrimitives();
      transplant(crop, randomBedId(), '2026-04-20');

      await repository.updateWithDiff(current, crop.toPrimitives());

      const found = await repository.findOwnedById(crop.id, crop.userId);
      expect(found?.transplantedAt?.toString()).toBe('2026-04-20');
      expect(found?.toPrimitives().transplants).toEqual(
        crop.toPrimitives().transplants
      );
    });
  });

  describe('seed lot, hole and germination day', () => {
    it('stores a corrected lot as a Mongo UUID and keeps the hole', async () => {
      const crop = PlantInstanceMother.sownFromLot();
      await repository.save(crop);
      const seedLotId = randomSeedLotId();

      const doc = await writeChange(crop, { seedLotId });

      expect(doc.seedLotId).toEqual(toMongoId(seedLotId));
      expect(doc.holeId).toBe(crop.holeId);
    });

    it('stores the germination day as a calendar day and removes it on clear', async () => {
      const crop = PlantInstanceMother.create();
      await repository.save(crop);

      const set = await writeChange(crop, {
        germinatedAt: PlantInstanceMother.germinatedOn('2026-03-09')
      });
      expect(set.germinatedAt).toBe('2026-03-09');

      const cleared = await writeChange(crop, {
        germinatedAt: null,
        seedLotId: null
      });
      expect(cleared).not.toHaveProperty('germinatedAt');
      expect(cleared).not.toHaveProperty('seedLotId');
    });
  });

  it('removes the estimated mark of an arrival together with the new sowing day', async () => {
    const crop = PlantInstanceMother.arrived({
      sownAt: '2026-03-01',
      arrivedAt: '2026-05-12',
      sownAtEstimated: true
    });
    await repository.save(crop);

    const doc = await writeChange(crop, {
      sownAt: PlantInstanceMother.sownOn('2026-03-05')
    });

    expect(doc.sownAt).toBe('2026-03-05');
    expect(doc.arrival).toStrictEqual({ arrivedAt: '2026-05-12' });
  });

  describe('bought seedlings', () => {
    const planted = (value: string): CalendarDate =>
      CalendarDate.parse(value, 'boughtSeedling.plantedAt');

    it('stores the whole record when a crop becomes a bought seedling', async () => {
      const crop = PlantInstanceMother.create({
        sownAt: PlantInstanceMother.sownOn('2026-05-10')
      });
      await repository.save(crop);

      const doc = await writeChange(crop, {
        sownAt: PlantInstanceMother.sownOn('2026-03-25'),
        boughtSeedling: { plantedAt: planted('2026-05-10') }
      });

      expect(doc.boughtSeedling).toEqual({ plantedAt: '2026-05-10' });
      expect(doc.sownAt).toBe('2026-03-25');
    });

    it('stores a corrected planting day and keeps the flag', async () => {
      const crop = PlantInstanceMother.boughtSeedling({
        plantedAt: '2026-05-10',
        sownAt: '2026-03-25',
        sownAtEstimated: true
      });
      await repository.save(crop);

      const doc = await writeChange(crop, {
        boughtSeedling: { plantedAt: planted('2026-05-12') }
      });

      expect(doc.boughtSeedling).toEqual({
        plantedAt: '2026-05-12',
        sownAtEstimated: true
      });
    });

    it('removes the estimated flag instead of storing false', async () => {
      const crop = PlantInstanceMother.boughtSeedling({
        plantedAt: '2026-05-10',
        sownAt: '2026-03-25',
        sownAtEstimated: true
      });
      await repository.save(crop);

      const doc = await writeChange(crop, {
        boughtSeedling: { sownAtEstimated: false }
      });

      expect(doc.boughtSeedling).toEqual({ plantedAt: '2026-05-10' });
      expect(doc.boughtSeedling).not.toHaveProperty('sownAtEstimated');
    });

    it('reads back a bought seedling with its nursery', async () => {
      const crop = PlantInstanceMother.boughtSeedling({
        plantedAt: '2026-05-10',
        sownAt: '2026-03-25',
        nursery: 'Vivero del barrio'
      });
      await repository.save(crop);

      const stored = await repository.findOwnedById(crop.id, crop.userId);

      expect(stored?.toPrimitives()).toEqual(crop.toPrimitives());
      expect(stored?.boughtSeedling?.nursery).toBe('Vivero del barrio');
    });

    it('removes the nursery name instead of storing null', async () => {
      const crop = PlantInstanceMother.boughtSeedling({
        plantedAt: '2026-05-10',
        sownAt: '2026-03-25',
        nursery: 'Vivero del barrio'
      });
      await repository.save(crop);

      const doc = await writeChange(crop, {
        boughtSeedling: { nursery: null }
      });

      expect(doc.boughtSeedling).toStrictEqual({ plantedAt: '2026-05-10' });
    });

    it('removes the record instead of storing null', async () => {
      const crop = PlantInstanceMother.boughtSeedling({
        plantedAt: '2026-05-10',
        sownAt: '2026-03-25'
      });
      await repository.save(crop);

      const doc = await writeChange(crop, { boughtSeedling: null });

      expect(doc).not.toHaveProperty('boughtSeedling');
      expect(doc.sownAt).toBe('2026-03-25');
    });
  });

  describe('sowing order', () => {
    // UUIDs are stored as binary, whose byte order matches the order of their
    // lowercase hex strings.
    const inStoredIdOrder = (ids: string[]): string[] =>
      [...ids].sort((a, b) => (a < b ? -1 : 1));
    const sownCrop = (
      userId: ReturnType<typeof randomUserId>,
      bedId: ReturnType<typeof randomBedId>,
      day: string
    ): ReturnType<typeof PlantInstanceMother.create> =>
      PlantInstanceMother.create({
        userId,
        bedId,
        sownAt: PlantInstanceMother.sownOn(day)
      });

    it.each([
      ['asc', ['2026-03-01', '2026-03-05', '2026-03-10']],
      ['desc', ['2026-03-10', '2026-03-05', '2026-03-01']]
    ] as const)(
      'lists crops in %s sowing order',
      async (order, expectedDays) => {
        const userId = randomUserId();
        const bedId = randomBedId();
        for (const day of ['2026-03-05', '2026-03-10', '2026-03-01']) {
          await repository.save(sownCrop(userId, bedId, day));
        }

        const result = await repository.listOwnedActive({
          userId,
          sort: { field: 'sownAt', order },
          pagination: { page: 1, limit: 10 }
        });

        expect(result.data.map((crop) => crop.sownAt.toString())).toEqual(
          expectedDays
        );
      }
    );

    it('breaks ties between crops sown on the same day by crop id', async () => {
      const userId = randomUserId();
      const bedId = randomBedId();
      const crops = Array.from({ length: 3 }, () =>
        sownCrop(userId, bedId, '2026-03-05')
      );
      for (const crop of crops) {
        await repository.save(crop);
      }

      const result = await repository.listOwnedActive({
        userId,
        sort: { field: 'sownAt', order: 'asc' },
        pagination: { page: 1, limit: 10 }
      });

      expect(result.data.map((crop) => crop.id)).toEqual(
        inStoredIdOrder(crops.map((crop) => crop.id))
      );
    });

    const sameHome = (
      field: 'bedId' | 'plantId',
      crop: PlantInstance
    ): Pick<PlantInstance, 'bedId'> | Pick<PlantInstance, 'plantId'> =>
      field === 'bedId' ? { bedId: crop.bedId } : { plantId: crop.plantId };

    const homesOf = (
      field: 'bedId' | 'plantId',
      crops: readonly PlantInstance[]
    ): { bedIds: string[] } | { plantIds: string[] } =>
      field === 'bedId'
        ? { bedIds: crops.map((crop) => crop.bedId) }
        : { plantIds: crops.map((crop) => crop.plantId) };

    it.each(['bedId', 'plantId'] as const)(
      'lists only the active crops of the owner in a list of %s values, earliest sown first',
      async (field) => {
        const userId = randomUserId();
        const first = sownCrop(userId, randomBedId(), '2026-03-05');
        const second = sownCrop(userId, randomBedId(), '2026-03-01');
        const elsewhere = PlantInstanceMother.create({ userId });
        const foreign = PlantInstanceMother.create(sameHome(field, first));
        const removed = PlantInstanceMother.create({
          userId,
          ...sameHome(field, second),
          instanceStatus: PlantInstanceLifecycleStatus.REMOVED,
          removedAt: new Date()
        });
        for (const crop of [first, second, elsewhere, foreign, removed]) {
          await repository.save(crop);
        }

        const result = await repository.listOwnedActive({
          userId,
          ...homesOf(field, [first, second]),
          sort: { field: 'sownAt', order: 'asc' },
          pagination: { page: 1, limit: 1 }
        });

        expect(result.data.map((crop) => crop.id)).toEqual([second.id]);
        expect(result.pagination).toMatchObject({
          totalItems: 2,
          totalPages: 2
        });
      }
    );

    it('returns the same crops for a one-item list as for its single id', async () => {
      const userId = randomUserId();
      const bedId = randomBedId();
      const crops = ['2026-03-01', '2026-03-05'].map((day) =>
        sownCrop(userId, bedId, day)
      );
      for (const crop of [
        ...crops,
        sownCrop(userId, randomBedId(), '2026-03-02')
      ]) {
        await repository.save(crop);
      }

      const result = await repository.listOwnedActive({
        userId,
        bedIds: [bedId],
        sort: { field: 'sownAt', order: 'desc' },
        pagination: { page: 1, limit: 10 }
      });

      expect(result.data.map((crop) => crop.id)).toEqual(
        [...crops].reverse().map((crop) => crop.id)
      );
    });

    it('returns the crops of a bed earliest sown first, then by crop id', async () => {
      const userId = randomUserId();
      const bedId = randomBedId();
      const late = sownCrop(userId, bedId, '2026-03-10');
      const early = sownCrop(userId, bedId, '2026-03-01');
      const sameDay = [
        sownCrop(userId, bedId, '2026-03-05'),
        sownCrop(userId, bedId, '2026-03-05')
      ];
      for (const crop of [late, early, ...sameDay]) {
        await repository.save(crop);
      }

      const crops = await repository.findActiveByBedIds([bedId], userId);

      expect(crops.map((crop) => crop.id)).toEqual([
        early.id,
        ...inStoredIdOrder(sameDay.map((crop) => crop.id)),
        late.id
      ]);
    });
  });

  describe('query index execution analysis', () => {
    const getStageNames = (plan: Record<string, unknown>): string[] => {
      const stages: string[] = [];
      const traverse = (node: unknown) => {
        if (!node || typeof node !== 'object') return;
        const obj = node as Record<string, unknown>;
        if (typeof obj.stage === 'string') {
          stages.push(obj.stage);
        }
        if (obj.inputStage) traverse(obj.inputStage);
        if (Array.isArray(obj.inputStages)) obj.inputStages.forEach(traverse);
      };
      traverse(plan);
      return stages;
    };

    it('uses compound index for finding owned active crop by id and never COLLSCAN', async () => {
      const crop = PlantInstanceMother.create();
      await repository.save(crop);

      const explain = (await db
        .collection<MongoPlantInstanceDocument>('plant_instances')
        .find({
          _id: toMongoId(crop.id),
          userId: toMongoId(crop.userId),
          instanceStatus: PlantInstanceLifecycleStatus.ACTIVE
        })
        .explain('executionStats')) as Record<string, unknown>;

      const executionStages = getStageNames(
        (explain.executionStats as Record<string, unknown>)
          ?.executionStages as Record<string, unknown>
      );

      expect(executionStages).toContain('IXSCAN');
      expect(executionStages).not.toContain('COLLSCAN');
    });

    it('uses a compound index for listing crops sorted by sowing day and never COLLSCAN', async () => {
      const crop = PlantInstanceMother.create();
      await repository.save(crop);

      const explain = (await db
        .collection<MongoPlantInstanceDocument>('plant_instances')
        .find({
          userId: toMongoId(crop.userId),
          instanceStatus: PlantInstanceLifecycleStatus.ACTIVE
        })
        .sort({ sownAt: -1, _id: -1 })
        .explain('executionStats')) as Record<string, unknown>;

      const executionStages = getStageNames(
        (explain.executionStats as Record<string, unknown>)
          ?.executionStages as Record<string, unknown>
      );

      expect(executionStages).toContain('IXSCAN');
      expect(executionStages).not.toContain('COLLSCAN');
      expect(executionStages).not.toContain('SORT');
    });

    it('uses compound index for finding active crops by bed id and never COLLSCAN', async () => {
      const crop = PlantInstanceMother.create();
      await repository.save(crop);

      const explain = (await db
        .collection<MongoPlantInstanceDocument>('plant_instances')
        .find({
          bedId: toMongoId(crop.bedId),
          userId: toMongoId(crop.userId),
          instanceStatus: PlantInstanceLifecycleStatus.ACTIVE
        })
        .sort({ sownAt: 1, _id: 1 })
        .explain('executionStats')) as Record<string, unknown>;

      const executionStages = getStageNames(
        (explain.executionStats as Record<string, unknown>)
          ?.executionStages as Record<string, unknown>
      );

      expect(executionStages).toContain('IXSCAN');
      expect(executionStages).not.toContain('COLLSCAN');
      expect(executionStages).not.toContain('SORT');
    });

    it.each([
      ['bed', 'bedId'],
      ['plant', 'plantId']
    ] as const)(
      'uses a compound index for listing crops of one %s sorted by sowing day and never COLLSCAN',
      async (_label, field) => {
        const crop = PlantInstanceMother.create();
        await repository.save(crop);

        const explain = (await db
          .collection<MongoPlantInstanceDocument>('plant_instances')
          .find({
            userId: toMongoId(crop.userId),
            [field]: toMongoId(crop[field]),
            instanceStatus: PlantInstanceLifecycleStatus.ACTIVE
          })
          .sort({ sownAt: -1, _id: -1 })
          .explain('executionStats')) as Record<string, unknown>;

        const executionStages = getStageNames(
          (explain.executionStats as Record<string, unknown>)
            ?.executionStages as Record<string, unknown>
        );

        expect(executionStages).toContain('IXSCAN');
        expect(executionStages).not.toContain('COLLSCAN');
        expect(executionStages).not.toContain('SORT');
      }
    );

    it.each([
      ['beds', 'bedId'],
      ['plants', 'plantId']
    ] as const)(
      'lists crops of several %s through the compound index, never COLLSCAN or an in-memory SORT',
      async (_label, field) => {
        const userId = randomUserId();
        const crops = [
          PlantInstanceMother.create({ userId }),
          PlantInstanceMother.create({ userId })
        ];
        for (const crop of crops) {
          await repository.save(crop);
        }

        const ids = crops.map((crop) => crop[field]);
        const plan = await planOfTheOnlyFind('plant_instances', () =>
          repository.listOwnedActive({
            userId,
            ...(field === 'bedId' ? { bedIds: ids } : { plantIds: ids }),
            pagination: { page: 1, limit: 10 }
          })
        );
        const executionStages = plan.map(({ stage }) => stage);

        expect(executionStages).toContain('IXSCAN');
        expect(executionStages).not.toContain('COLLSCAN');
        expect(executionStages).not.toContain('SORT');
      }
    );
  });

  describe('crop endings', () => {
    const AT = new Date('2026-09-16T08:00:00.000Z');

    const removeStored = async (
      crop: PlantInstance,
      ending: Parameters<PlantInstance['markAsRemoved']>[0]
    ): Promise<Record<string, unknown>> => {
      await repository.save(crop);
      const current = crop.toPrimitives();
      crop.markAsRemoved(ending, 'gardener', AT);
      await repository.updateWithDiff(current, crop.toPrimitives());

      return storedRecord(crop);
    };

    it('stores the reason, the end day and the final growth status of a harvest', async () => {
      const crop = PlantInstanceMother.create({
        sownAt: PlantInstanceMother.sownOn('2026-03-10')
      });

      const doc = await removeStored(crop, {
        reason: CropEndReason.HARVESTED,
        on: CalendarDate.parse('2026-09-15', 'endedAt')
      });

      expect(doc).toMatchObject({
        instanceStatus: 'removed',
        endReason: 'harvested',
        endedAt: '2026-09-15',
        growthStatus: 'harvested'
      });
      const [reloaded] = await repository.findEndedStaySources({
        userId: crop.userId,
        bedIds: [crop.bedId],
        includedPresenceEndReasons: []
      });
      expect(reloaded?.toPrimitives()).toEqual({
        ...crop.toPrimitives(),
        version: crop.version + 1
      });
    });

    it('stores no end day for a crop removed by mistake', async () => {
      const doc = await removeStored(PlantInstanceMother.create(), {
        reason: CropEndReason.MISTAKE
      });

      expect(doc.endReason).toBe('mistake');
      expect(doc).not.toHaveProperty('endedAt');
    });

    it('stores neither a reason nor an end day for crops removed with their bed', async () => {
      const crop = PlantInstanceMother.create();
      await repository.save(crop);

      await repository.markAllInBedAsRemoved(
        crop.bedId,
        crop.userId,
        AT,
        'system'
      );

      const doc = await storedRecord(crop);
      expect(doc.instanceStatus).toBe('removed');
      expect(doc).not.toHaveProperty('endReason');
      expect(doc).not.toHaveProperty('endedAt');
    });
  });

  describe('findOwnedById', () => {
    it('returns a growing crop and a removed one to their owner', async () => {
      const growing = PlantInstanceMother.create();
      const harvested = PlantInstanceMother.removedWith(
        CropEndReason.HARVESTED
      );
      await repository.saveMany([growing, harvested]);

      for (const crop of [growing, harvested]) {
        const found = await repository.findOwnedById(crop.id, crop.userId);

        expect(found?.toPrimitives()).toEqual(crop.toPrimitives());
      }
    });

    it('returns nothing for a crop of another user or a missing one', async () => {
      const crop = PlantInstanceMother.create();
      await repository.save(crop);

      await expect(
        repository.findOwnedById(crop.id, randomUserId())
      ).resolves.toBeNull();
      await expect(
        repository.findOwnedById(PlantInstanceMother.create().id, crop.userId)
      ).resolves.toBeNull();
    });
  });

  describe('a set of crops in any status', () => {
    const idsOf = (crops: readonly PlantInstance[]): string[] =>
      crops.map(({ id }) => id).sort((a, b) => a.localeCompare(b));

    it('returns growing and removed crops, only those of the owner when one is given', async () => {
      const userId = randomUserId();
      const growing = PlantInstanceMother.create({ userId });
      const removed = PlantInstanceMother.removedWith(
        CropEndReason.HARVESTED,
        undefined,
        { userId }
      );
      const foreign = PlantInstanceMother.create();
      await repository.saveMany([growing, removed, foreign]);
      const ids = [
        growing.id,
        growing.id,
        removed.id,
        foreign.id,
        randomPlantInstanceId()
      ];

      expect(idsOf(await repository.findOwnedByIds(ids, userId))).toEqual(
        idsOf([growing, removed])
      );
      expect(idsOf(await repository.findOfAnyOwnerByIds(ids))).toEqual(
        idsOf([growing, removed, foreign])
      );
    });

    it('returns nothing without asking the database when no crop is given', async () => {
      const find = jest.spyOn(Collection.prototype, 'find');

      try {
        expect(await repository.findOwnedByIds([], randomUserId())).toEqual([]);
        expect(await repository.findOfAnyOwnerByIds([])).toEqual([]);
        expect(find).not.toHaveBeenCalled();
      } finally {
        find.mockRestore();
      }
    });

    it('sees a crop where the transaction it runs in moved it', async () => {
      const crop = PlantInstanceMother.create();
      const before = crop.toPrimitives();
      await repository.save(crop);
      const bedId = randomBedId();
      const [owned, ofAnyOwner] = await context.container
        .resolve<UnitOfWork>('unitOfWork')
        .run(async () => {
          await repository.updateWithDiff(before, { ...before, bedId });
          const byOwner = await repository.findOwnedByIds(
            [crop.id],
            crop.userId
          );

          return [byOwner, await repository.findOfAnyOwnerByIds([crop.id])];
        });

      expect(owned?.map((found) => found.bedId)).toEqual([bedId]);
      expect(ofAnyOwner?.map((found) => found.bedId)).toEqual([bedId]);
    });
  });

  describe('findAllOwnedBy', () => {
    it("returns every crop of the owner, removed ones included, and none of another user's", async () => {
      const userId = randomUserId();
      const active = PlantInstanceMother.create({ userId });
      const harvested = PlantInstanceMother.removedWith(
        CropEndReason.HARVESTED,
        PlantInstanceMother.DEFAULT_ENDED_AT,
        { userId }
      );
      const foreign = PlantInstanceMother.create();
      await repository.saveMany([active, harvested, foreign]);

      const found = await repository.findAllOwnedBy(userId);

      expect(
        found.map(({ id }) => id).sort((a, b) => a.localeCompare(b))
      ).toEqual([active.id, harvested.id].sort((a, b) => a.localeCompare(b)));
      expect(
        found.find(({ id }) => id === harvested.id)?.toPrimitives()
      ).toMatchObject({
        instanceStatus: harvested.instanceStatus,
        endReason: CropEndReason.HARVESTED,
        endedAt: PlantInstanceMother.DEFAULT_ENDED_AT
      });
    });

    it('returns an empty list for a user who owns no crop', async () => {
      await repository.save(PlantInstanceMother.create());

      await expect(repository.findAllOwnedBy(randomUserId())).resolves.toEqual(
        []
      );
    });
  });

  describe('findEndedStaySources', () => {
    const userId = randomUserId();
    const bedId = randomBedId();
    const otherBedId = randomBedId();

    const sourceIds = async (
      params: Partial<
        Parameters<PlantInstanceRepository['findEndedStaySources']>[0]
      > = {}
    ): Promise<string[]> =>
      (
        await repository.findEndedStaySources({
          userId,
          bedIds: [bedId],
          includedPresenceEndReasons: [],
          ...params
        })
      )
        .map(({ id }) => id)
        .sort((a, b) => a.localeCompare(b));

    const sorted = (ids: string[]): string[] =>
      [...ids].sort((a, b) => a.localeCompare(b));

    it('returns only the removed crops of the user in the given beds', async () => {
      const harvested = PlantInstanceMother.removedWith(
        CropEndReason.HARVESTED,
        '2026-09-15',
        { userId, bedId }
      );
      const legacy = PlantInstanceMother.legacyRemoved({ userId, bedId });
      await repository.saveMany([
        harvested,
        legacy,
        PlantInstanceMother.create({ userId, bedId }),
        PlantInstanceMother.legacyRemoved({ bedId }),
        PlantInstanceMother.legacyRemoved({ userId, bedId: otherBedId })
      ]);

      await expect(sourceIds()).resolves.toEqual(
        sorted([harvested.id, legacy.id])
      );
    });

    it('leaves out crops removed by mistake unless they are asked for', async () => {
      const mistaken = PlantInstanceMother.removedWith(
        CropEndReason.MISTAKE,
        undefined,
        { userId, bedId }
      );
      await repository.save(mistaken);

      await expect(sourceIds()).resolves.toEqual([]);
      await expect(
        sourceIds({ includedPresenceEndReasons: [CropEndReason.MISTAKE] })
      ).resolves.toEqual([mistaken.id]);
    });

    it('keeps only the presence-only ends that are asked for', async () => {
      const [thinned, notGerminated, mistaken] = [
        CropEndReason.THINNED,
        CropEndReason.NOT_GERMINATED,
        CropEndReason.MISTAKE
      ].map((reason) =>
        PlantInstanceMother.removedWith(reason, undefined, { userId, bedId })
      );
      await repository.saveMany([thinned!, notGerminated!, mistaken!]);

      await expect(
        sourceIds({ includedPresenceEndReasons: [CropEndReason.THINNED] })
      ).resolves.toEqual([thinned!.id]);
      await expect(
        sourceIds({
          includedPresenceEndReasons: [
            CropEndReason.NOT_GERMINATED,
            CropEndReason.MISTAKE
          ]
        })
      ).resolves.toEqual(sorted([notGerminated!.id, mistaken!.id]));
    });

    it('leaves out crops sown after the last day asked for', async () => {
      const early = PlantInstanceMother.legacyRemoved({
        userId,
        bedId,
        sownAt: PlantInstanceMother.sownOn('2026-03-01')
      });
      await repository.saveMany([
        early,
        PlantInstanceMother.legacyRemoved({
          userId,
          bedId,
          sownAt: PlantInstanceMother.sownOn('2026-05-02')
        })
      ]);

      await expect(
        sourceIds({ enteredNotAfter: '2026-05-01' })
      ).resolves.toEqual([early.id]);
    });

    it('returns a crop still growing elsewhere that was transplanted out of a given bed', async () => {
      const movedOut = PlantInstanceMother.withTransplants(
        [bedId, randomBedId()],
        ['2026-04-15'],
        { userId }
      );
      const movedFromElsewhere = PlantInstanceMother.withTransplants(
        [otherBedId, randomBedId()],
        ['2026-04-15'],
        { userId }
      );
      await repository.saveMany([movedOut, movedFromElsewhere]);

      await expect(sourceIds()).resolves.toEqual([movedOut.id]);
    });

    it('reads both kinds of source through their indexes, never COLLSCAN', async () => {
      await repository.saveMany([
        PlantInstanceMother.legacyRemoved({ userId, bedId }),
        PlantInstanceMother.withTransplants(
          [bedId, randomBedId()],
          ['2026-04-15'],
          { userId }
        ),
        ...Array.from({ length: 20 }, () =>
          PlantInstanceMother.legacyRemoved({ userId, bedId: otherBedId })
        )
      ]);

      const plan = await planOfTheOnlyFind('plant_instances', () =>
        repository.findEndedStaySources({
          userId,
          bedIds: [bedId],
          includedPresenceEndReasons: [],
          enteredNotAfter: '2026-12-31'
        })
      );

      expect(plan.map(({ stage }) => stage)).not.toContain('COLLSCAN');
      expect(plan.map(({ indexName }) => indexName)).toEqual(
        expect.arrayContaining([
          'plant_instances_user_bed_idx',
          'plant_instances_user_transplant_source_idx'
        ])
      );
    });
  });

  describe('crops in beds shared by other owners', () => {
    const userId = randomUserId();
    const ownerId = randomUserId();
    const ownBedId = randomBedId();
    const sharedBedId = randomBedId();
    const sharedBeds = [{ ownerId, bedIds: [sharedBedId] }];
    const pagination = { page: 1, limit: 10 };

    const sortedIds = (crops: readonly PlantInstance[]): string[] =>
      crops.map(({ id }) => id).sort((a, b) => a.localeCompare(b));

    it('lists own and shared crops in one page and nothing else of the owner', async () => {
      const own = PlantInstanceMother.create({ userId, bedId: ownBedId });
      const shared = PlantInstanceMother.create({
        userId: ownerId,
        bedId: sharedBedId
      });
      await repository.saveMany([
        own,
        shared,
        PlantInstanceMother.create({ userId: ownerId }),
        PlantInstanceMother.create({ bedId: sharedBedId }),
        PlantInstanceMother.legacyRemoved({
          userId: ownerId,
          bedId: sharedBedId
        })
      ]);

      const page = await repository.listOwnedActive({
        userId,
        bedIds: [ownBedId, sharedBedId],
        sharedBeds,
        pagination
      });

      expect(sortedIds(page.data)).toEqual(sortedIds([own, shared]));
      expect(page.pagination.totalItems).toBe(2);
    });

    it('applies the plant filter to own and shared crops', async () => {
      const own = PlantInstanceMother.create({ userId, bedId: ownBedId });
      await repository.saveMany([
        own,
        PlantInstanceMother.create({ userId: ownerId, bedId: sharedBedId })
      ]);

      const page = await repository.listOwnedActive({
        userId,
        bedIds: [ownBedId, sharedBedId],
        plantIds: [own.plantId],
        sharedBeds,
        pagination
      });

      expect(sortedIds(page.data)).toEqual([own.id]);
    });

    it('finds the ended stays of shared beds, also without own beds', async () => {
      const own = PlantInstanceMother.legacyRemoved({
        userId,
        bedId: ownBedId
      });
      const shared = PlantInstanceMother.legacyRemoved({
        userId: ownerId,
        bedId: sharedBedId
      });
      await repository.saveMany([
        own,
        shared,
        PlantInstanceMother.legacyRemoved({ userId: ownerId })
      ]);
      const sources = (bedIds: string[]): Promise<PlantInstance[]> =>
        repository.findEndedStaySources({
          userId,
          bedIds,
          sharedBeds,
          includedPresenceEndReasons: []
        });

      expect(sortedIds(await sources([ownBedId]))).toEqual(
        sortedIds([own, shared])
      );
      expect(sortedIds(await sources([]))).toEqual([shared.id]);
    });

    it('reads both lists through indexes, never COLLSCAN', async () => {
      await repository.saveMany([
        PlantInstanceMother.create({ userId, bedId: ownBedId }),
        ...Array.from({ length: 20 }, () => PlantInstanceMother.create())
      ]);

      const listPlan = await planOfTheOnlyFind('plant_instances', () =>
        repository.listOwnedActive({
          userId,
          bedIds: [ownBedId, sharedBedId],
          sharedBeds,
          pagination
        })
      );
      const historyPlan = await planOfTheOnlyFind('plant_instances', () =>
        repository.findEndedStaySources({
          userId,
          bedIds: [ownBedId],
          sharedBeds,
          includedPresenceEndReasons: []
        })
      );

      for (const plan of [listPlan, historyPlan]) {
        const stages = plan.map(({ stage }) => stage);
        expect(stages).toContain('IXSCAN');
        expect(stages).not.toContain('COLLSCAN');
      }
    });
  });

  describe('findIdsRetiredWithBed', () => {
    const userId = randomUserId();
    const bedId = randomBedId();
    const DELETED_AT = new Date('2026-12-08T10:15:30.000Z');
    const BEFORE_DELETION = new Date('2026-12-01T09:00:00.000Z');

    const retiredIds = async (): Promise<string[]> =>
      (await repository.findIdsRetiredWithBed(bedId, userId, DELETED_AT)).sort(
        (a, b) => a.localeCompare(b)
      );

    const sorted = (ids: string[]): string[] =>
      [...ids].sort((a, b) => a.localeCompare(b));

    it('returns the crops still in the bed and those removed with it', async () => {
      const stillGrowing = PlantInstanceMother.create({ userId, bedId });
      const removedWithTheBed = PlantInstanceMother.legacyRemoved({
        userId,
        bedId,
        removedAt: DELETED_AT
      });
      const sweptLater = PlantInstanceMother.legacyRemoved({
        userId,
        bedId,
        removedAt: new Date('2026-12-09T03:00:00.000Z')
      });
      await repository.saveMany([stillGrowing, removedWithTheBed, sweptLater]);

      const found = await retiredIds();

      expect(found).toEqual(
        sorted([stillGrowing.id, removedWithTheBed.id, sweptLater.id])
      );
    });

    it('returns a crop moved into the bed from another bed', async () => {
      const movedIn = PlantInstanceMother.withTransplants(
        [randomBedId(), bedId],
        ['2026-04-15'],
        { userId }
      );
      await repository.save(movedIn);

      const found = await retiredIds();

      expect(found).toEqual([movedIn.id]);
    });

    it.each([
      CropEndReason.HANDED_OVER,
      CropEndReason.DEAD,
      CropEndReason.MISTAKE
    ])(
      'leaves out a crop removed at that instant as %s, which was announced on its own',
      async (reason) => {
        await repository.save(
          PlantInstanceMother.removedWith(reason, '2026-12-08', {
            userId,
            bedId,
            removedAt: DELETED_AT
          })
        );

        await expect(retiredIds()).resolves.toEqual([]);
      }
    );

    it('leaves out crops moved out, removed before the deletion, or of another gardener', async () => {
      await repository.saveMany([
        PlantInstanceMother.withTransplants(
          [bedId, randomBedId()],
          ['2026-04-15'],
          { userId }
        ),
        PlantInstanceMother.removedWith(CropEndReason.HARVESTED, '2026-11-30', {
          userId,
          bedId,
          removedAt: BEFORE_DELETION
        }),
        PlantInstanceMother.create({ userId: randomUserId(), bedId })
      ]);

      const found = await retiredIds();

      expect(found).toEqual([]);
    });

    it('reads the crops of the bed through the bed index, never COLLSCAN', async () => {
      await repository.saveMany([
        PlantInstanceMother.create({ userId, bedId }),
        ...Array.from({ length: 20 }, () =>
          PlantInstanceMother.create({ userId, bedId: randomBedId() })
        )
      ]);

      const plan = await planOfTheOnlyFind('plant_instances', () =>
        repository.findIdsRetiredWithBed(bedId, userId, DELETED_AT)
      );

      expect(plan).toContainEqual({
        stage: 'IXSCAN',
        indexName: 'plant_instances_user_bed_idx'
      });
      expect(plan.map(({ stage }) => stage)).not.toContain('COLLSCAN');
    });
  });

  describe('confirmed sowings', () => {
    it('removes the field when the confirmation is taken back', async () => {
      const crop = PlantInstanceMother.sownHere();
      await repository.save(crop);
      expect(await storedRecord(crop)).toHaveProperty('sownHere', true);

      expect(await writeChange(crop, { sownHere: false })).not.toHaveProperty(
        'sownHere'
      );
    });

    it('takes back in one write only those of the active crops of the list and owner', async () => {
      const userId = randomUserId();
      const confirmed = [
        PlantInstanceMother.sownHere({ userId, version: 2 }),
        PlantInstanceMother.sownHere({ userId })
      ];
      const untouched = [
        PlantInstanceMother.sownHere({ userId }),
        PlantInstanceMother.create({ userId }),
        PlantInstanceMother.removedWith(CropEndReason.HARVESTED, undefined, {
          userId,
          sownHere: true
        }),
        PlantInstanceMother.sownHere()
      ];
      await repository.saveMany([...confirmed, ...untouched]);
      const recordsOf = (crops: PlantInstance[]) =>
        Promise.all(crops.map((crop) => storedRecord(crop)));
      const before = await recordsOf(untouched);
      const updateMany = jest.spyOn(Collection.prototype, 'updateMany');

      try {
        await repository.takeBackSowings(
          [...confirmed, ...untouched.slice(1)].map(({ id }) => id),
          userId,
          { by: 'editor', at: EDITED_AT }
        );
        expect(updateMany).toHaveBeenCalledTimes(1);
      } finally {
        updateMany.mockRestore();
      }

      const taken = await recordsOf(confirmed);
      expect(taken.map(({ version }) => version)).toEqual([3, 1]);
      for (const record of taken) {
        expect(record).not.toHaveProperty('sownHere');
        expect(record.metadata).toMatchObject({
          updatedAt: EDITED_AT,
          updatedBy: 'editor'
        });
      }
      expect(await recordsOf(untouched)).toEqual(before);
    });
  });

  describe('crops of any owner', () => {
    it('finds the one of another owner and not a deleted one', async () => {
      const foreign = PlantInstanceMother.create();
      const deleted = PlantInstanceMother.removed();
      await repository.save(foreign);
      await repository.save(deleted);

      await expect(
        repository.findActiveOfAnyOwnerById(foreign.id)
      ).resolves.toMatchObject({ id: foreign.id, userId: foreign.userId });
      await expect(
        repository.findActiveOfAnyOwnerById(deleted.id)
      ).resolves.toBeNull();
      const found = await repository.findActiveOfAnyOwnerByIds([
        foreign.id,
        foreign.id,
        deleted.id
      ]);
      expect(found.map(({ id }) => id)).toEqual([foreign.id]);
      await expect(repository.findActiveOfAnyOwnerByIds([])).resolves.toEqual(
        []
      );
    });

    it('finds a removed one when asked for any state', async () => {
      const removed = PlantInstanceMother.removedWith(CropEndReason.HARVESTED);
      await repository.save(removed);

      const found = await repository.findOfAnyOwnerById(removed.id);

      expect(found?.toPrimitives()).toEqual(removed.toPrimitives());
      await expect(
        repository.findOfAnyOwnerById(randomPlantInstanceId())
      ).resolves.toBeNull();
    });

    it('sees a crop stored by the transaction it runs in', async () => {
      const crop = PlantInstanceMother.create();

      const found = await context.container
        .resolve<UnitOfWork>('unitOfWork')
        .run(async () => {
          await repository.save(crop);
          return repository.findOfAnyOwnerById(crop.id);
        });

      expect(found?.id).toBe(crop.id);
    });
  });

  describe('hasCropRemovedAsThinnedSince', () => {
    const userId = randomUserId();
    const bedId = randomBedId();
    const targetInstant = new Date('2026-12-08T10:15:30.000Z');

    it('returns true when a crop of the bed was removed as thinned at the exact instant', async () => {
      const crop = PlantInstanceMother.removedWith(
        CropEndReason.THINNED,
        '2026-12-08',
        {
          userId,
          bedId,
          removedAt: targetInstant
        }
      );
      await repository.save(crop);

      const result = await repository.hasCropRemovedAsThinnedSince(
        bedId,
        userId,
        targetInstant
      );

      expect(result).toBe(true);
    });

    it('returns true when a crop of the bed was removed as thinned after the instant', async () => {
      const later = new Date(targetInstant.getTime() + 1000);
      const crop = PlantInstanceMother.removedWith(
        CropEndReason.THINNED,
        '2026-12-08',
        {
          userId,
          bedId,
          removedAt: later
        }
      );
      await repository.save(crop);

      const result = await repository.hasCropRemovedAsThinnedSince(
        bedId,
        userId,
        targetInstant
      );

      expect(result).toBe(true);
    });

    it('returns false when a crop was removed as thinned before the instant', async () => {
      const earlier = new Date(targetInstant.getTime() - 1000);
      const crop = PlantInstanceMother.removedWith(
        CropEndReason.THINNED,
        '2026-12-08',
        {
          userId,
          bedId,
          removedAt: earlier
        }
      );
      await repository.save(crop);

      const result = await repository.hasCropRemovedAsThinnedSince(
        bedId,
        userId,
        targetInstant
      );

      expect(result).toBe(false);
    });

    it.each([
      CropEndReason.HARVESTED,
      CropEndReason.DEAD,
      CropEndReason.MISTAKE,
      CropEndReason.NOT_GERMINATED
    ])(
      'returns false when a crop was removed as %s at the instant',
      async (reason) => {
        const crop = PlantInstanceMother.removedWith(reason, '2026-12-08', {
          userId,
          bedId,
          removedAt: targetInstant
        });
        await repository.save(crop);

        const result = await repository.hasCropRemovedAsThinnedSince(
          bedId,
          userId,
          targetInstant
        );

        expect(result).toBe(false);
      }
    );

    it('returns false when a crop was removed as thinned for a different bed', async () => {
      const otherBedId = randomBedId();
      const crop = PlantInstanceMother.removedWith(
        CropEndReason.THINNED,
        '2026-12-08',
        {
          userId,
          bedId: otherBedId,
          removedAt: targetInstant
        }
      );
      await repository.save(crop);

      const result = await repository.hasCropRemovedAsThinnedSince(
        bedId,
        userId,
        targetInstant
      );

      expect(result).toBe(false);
    });

    it('returns false when a crop was removed as thinned for a different owner', async () => {
      const otherOwnerId = randomUserId();
      const crop = PlantInstanceMother.removedWith(
        CropEndReason.THINNED,
        '2026-12-08',
        {
          userId: otherOwnerId,
          bedId,
          removedAt: targetInstant
        }
      );
      await repository.save(crop);

      const result = await repository.hasCropRemovedAsThinnedSince(
        bedId,
        userId,
        targetInstant
      );

      expect(result).toBe(false);
    });

    it('reads through the bed index, never COLLSCAN, bounded by the crops of that bed', async () => {
      const otherBeds = Array.from({ length: 50 }, () => randomBedId());
      const otherReasons = [
        CropEndReason.HARVESTED,
        CropEndReason.DEAD,
        CropEndReason.MISTAKE,
        CropEndReason.NOT_GERMINATED
      ];
      const otherOwnerBedsCrops = otherBeds.map((otherBedId) =>
        PlantInstanceMother.removedWith(CropEndReason.THINNED, '2026-12-08', {
          userId,
          bedId: otherBedId,
          removedAt: targetInstant
        })
      );
      const otherOwnersCrops = Array.from({ length: 50 }, () =>
        PlantInstanceMother.removedWith(CropEndReason.THINNED, '2026-12-08', {
          userId: randomUserId(),
          bedId,
          removedAt: targetInstant
        })
      );
      const otherDaysCrop = PlantInstanceMother.removedWith(
        CropEndReason.THINNED,
        '2026-12-07',
        {
          userId,
          bedId,
          removedAt: new Date(targetInstant.getTime() - 86400000)
        }
      );
      const otherEndReasonsCrops = otherReasons.map((reason) =>
        PlantInstanceMother.removedWith(reason, '2026-12-08', {
          userId,
          bedId,
          removedAt: targetInstant
        })
      );
      const matchingCrop = PlantInstanceMother.removedWith(
        CropEndReason.THINNED,
        '2026-12-08',
        {
          userId,
          bedId,
          removedAt: targetInstant
        }
      );

      await repository.saveMany([
        ...otherOwnerBedsCrops,
        ...otherOwnersCrops,
        otherDaysCrop,
        ...otherEndReasonsCrops,
        matchingCrop
      ]);

      const { stages, totalDocsExamined } = await executionOfTheOnlyFind(
        'plant_instances',
        () =>
          repository.hasCropRemovedAsThinnedSince(bedId, userId, targetInstant)
      );

      expect(stages).toContainEqual({
        stage: 'IXSCAN',
        indexName: 'plant_instances_user_bed_idx'
      });
      expect(stages.map(({ stage }) => stage)).not.toContain('COLLSCAN');
      expect(totalDocsExamined).toBeLessThanOrEqual(otherReasons.length + 2);
    });
  });
});
