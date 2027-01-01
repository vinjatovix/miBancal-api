import { Binary } from 'bson';

import { randomBedId } from '../../../../../src/Contexts/Agro/Beds/domain/BedId.js';
import { CropEndReason } from '../../../../../src/Contexts/Agro/PlantInstances/domain/entities/types/CropEndReason.js';
import { PlantInstanceLifecycleStatus } from '../../../../../src/Contexts/Agro/PlantInstances/domain/entities/types/PlantLifecycleStatus.js';
import type { MongoPlantInstanceDocument } from '../../../../../src/Contexts/Agro/PlantInstances/infrastructure/persistence/types/MongoPlantInstanceDocument.js';
import { plantInstanceDomainMapper } from '../../../../../src/Contexts/Agro/PlantInstances/mappers/plantInstanceDomainMapper.js';
import { plantInstancePersistenceMapper } from '../../../../../src/Contexts/Agro/PlantInstances/mappers/plantInstancePersistenceMapper.js';
import { InvalidArgumentException } from '../../../../../src/Contexts/shared/domain/errors/index.js';
import { fromMongoId } from '../../../../../src/Contexts/shared/infrastructure/persistence/mongo/MongoId.js';
import { Coordinates } from '../../../../../src/shared/domain/value-objects/Coordinates.js';
import { PlantInstanceMother } from '../domain/mothers/PlantInstanceMother.js';
import { TransplantRecordMother } from '../domain/mothers/TransplantRecordMother.js';

describe('PlantInstance Mappers', () => {
  describe('plantInstancePersistenceMapper', () => {
    it('stores the seed lot as a Mongo UUID and the hole and germination day as text', () => {
      const crop = PlantInstanceMother.sownFromLot({
        germinatedAt: PlantInstanceMother.germinatedOn('2026-03-09')
      });

      const doc = plantInstancePersistenceMapper.toMongoDocument(crop);

      expect(doc.seedLotId).toBeInstanceOf(Binary);
      expect(fromMongoId(doc.seedLotId!)).toBe(crop.seedLotId);
      expect(doc.holeId).toBe(crop.holeId);
      expect(doc.germinatedAt).toBe('2026-03-09');
      expect(
        plantInstancePersistenceMapper.fromMongoDocument(doc).toPrimitives()
      ).toEqual(crop.toPrimitives());
    });

    it('stores the confirmed sowing as true and nothing when it is not', () => {
      const crop = PlantInstanceMother.sownHere();
      const doc = plantInstancePersistenceMapper.toMongoDocument(crop);
      const unconfirmed = plantInstancePersistenceMapper.toMongoDocument(
        PlantInstanceMother.create()
      );

      expect(doc.sownHere).toBe(true);
      expect(
        plantInstancePersistenceMapper.fromMongoDocument(doc).toPrimitives()
      ).toEqual(crop.toPrimitives());
      expect(unconfirmed).not.toHaveProperty('sownHere');
      expect(
        plantInstancePersistenceMapper.fromMongoDocument(unconfirmed).sownHere
      ).toBeUndefined();
    });

    it('reads a crop stored before confirmation marks existed with the same content and writes no sownHere', () => {
      const crop = PlantInstanceMother.create();
      const document = plantInstancePersistenceMapper.toMongoDocument(crop);

      const restored =
        plantInstancePersistenceMapper.fromMongoDocument(document);

      expect(restored.sownHere).toBeUndefined();
      expect(
        plantInstancePersistenceMapper.toMongoDocument(restored)
      ).toStrictEqual(document);
    });

    it('loads a crop stored before seed lots existed without lot, hole or germination day', () => {
      const doc = plantInstancePersistenceMapper.toMongoDocument(
        PlantInstanceMother.create()
      );

      expect(doc).not.toHaveProperty('seedLotId');
      expect(doc).not.toHaveProperty('holeId');
      expect(doc).not.toHaveProperty('germinatedAt');

      const primitives = plantInstancePersistenceMapper
        .fromMongoDocument(doc)
        .toPrimitives();
      expect(primitives).not.toHaveProperty('seedLotId');
      expect(primitives).not.toHaveProperty('holeId');
      expect(primitives).not.toHaveProperty('germinatedAt');
    });

    it('maps PlantInstance aggregate to Mongo document with all fields', () => {
      const plant = PlantInstanceMother.create({
        position: new Coordinates(20, 30),
        variety: 'San Marzano',
        notes: 'Needs staking',
        instanceStatus: PlantInstanceLifecycleStatus.REMOVED,
        removedAt: new Date('2026-06-01T10:00:00.000Z')
      });

      const doc = plantInstancePersistenceMapper.toMongoDocument(plant);

      expect(doc.position).toEqual({ x: 20, y: 30 });
      expect(doc.variety).toBe('San Marzano');
      expect(doc.notes).toBe('Needs staking');
      expect(doc.instanceStatus).toBe('removed');
      expect(doc.removedAt).toBe('2026-06-01T10:00:00.000Z');
      expect(doc.version).toBe(plant.version);
    });

    it('omits position completely from Mongo document when position is undefined', () => {
      const plant = PlantInstanceMother.create({
        position: undefined
      });

      const doc = plantInstancePersistenceMapper.toMongoDocument(plant);

      expect('position' in doc).toBe(false);
      expect(doc.position).toBeUndefined();
    });

    it('maps Mongo document back to PlantInstance aggregate', () => {
      const original = PlantInstanceMother.create({
        position: new Coordinates(45, 60),
        variety: 'Cherry',
        notes: 'Sweet variety'
      });
      const doc = plantInstancePersistenceMapper.toMongoDocument(original);

      const restored = plantInstancePersistenceMapper.fromMongoDocument(doc);

      expect(restored.id).toBe(original.id);
      expect(restored.userId).toBe(original.userId);
      expect(restored.bedId).toBe(original.bedId);
      expect(restored.plantId).toBe(original.plantId);
      expect(restored.position?.x).toBe(45);
      expect(restored.position?.y).toBe(60);
      expect(restored.variety).toBe('Cherry');
      expect(restored.notes).toBe('Sweet variety');
      expect(restored.version).toBe(original.version);
    });
  });

  describe('sowing and transplant days in storage', () => {
    it('loads the stored sowing day', () => {
      const doc = plantInstancePersistenceMapper.toMongoDocument(
        PlantInstanceMother.create({
          sownAt: PlantInstanceMother.sownOn('2026-03-01')
        })
      );

      const restored = plantInstancePersistenceMapper.fromMongoDocument(doc);

      expect(doc.sownAt).toBe('2026-03-01');
      expect(restored.sownAt.toString()).toBe('2026-03-01');
    });

    it('stores no transplant key when the crop has not been transplanted', () => {
      const doc = plantInstancePersistenceMapper.toMongoDocument(
        PlantInstanceMother.create()
      );

      expect('transplantedAt' in doc).toBe(false);
      expect('plantedAt' in doc).toBe(false);
      expect(
        plantInstancePersistenceMapper.fromMongoDocument(doc).transplantedAt
      ).toBeUndefined();
    });

    it('stores the history with bed and location ids as Mongo UUIDs and the latest day as transplant day', () => {
      const crop = PlantInstanceMother.transplantedOn(
        ['2026-04-01', '2026-04-20'],
        { sownAt: PlantInstanceMother.sownOn('2026-03-01') }
      );

      const doc = plantInstancePersistenceMapper.toMongoDocument(crop);

      expect(doc.transplantedAt).toBe('2026-04-20');
      const storedIds = (doc.transplants ?? []).flatMap((entry) => [
        entry.fromBedId,
        entry.fromLocationId,
        entry.toBedId,
        entry.toLocationId
      ]);
      expect(storedIds).toHaveLength(8);
      for (const id of storedIds) {
        expect(id).toBeInstanceOf(Binary);
      }
      expect(
        (doc.transplants ?? []).map((entry) => ({
          day: entry.transplantedAt,
          from: fromMongoId(entry.fromBedId),
          to: fromMongoId(entry.toBedId)
        }))
      ).toEqual(
        crop.transplants.map((entry) => ({
          day: entry.transplantedAt.toString(),
          from: entry.fromBedId,
          to: entry.toBedId
        }))
      );
    });

    it('stores history entries without locations when the beds had none', () => {
      const bedId = randomBedId();
      const crop = PlantInstanceMother.create({
        bedId,
        transplants: [
          TransplantRecordMother.between(randomBedId(), bedId, '2026-04-01', {
            withoutLocations: true
          })
        ]
      });

      const [entry] =
        plantInstancePersistenceMapper.toMongoDocument(crop).transplants ?? [];

      expect(entry).not.toHaveProperty('fromLocationId');
      expect(entry).not.toHaveProperty('toLocationId');
    });

    it('reads the history and the transplant day back', () => {
      const crop = PlantInstanceMother.transplantedOn([
        '2026-04-01',
        '2026-04-20'
      ]);

      const restored = plantInstancePersistenceMapper.fromMongoDocument(
        plantInstancePersistenceMapper.toMongoDocument(crop)
      );

      expect(restored.toPrimitives()).toEqual(crop.toPrimitives());
      expect(restored.transplantedAt?.toString()).toBe('2026-04-20');
    });

    it('stores no history key when the crop has not been transplanted', () => {
      const doc = plantInstancePersistenceMapper.toMongoDocument(
        PlantInstanceMother.create()
      );

      expect('transplants' in doc).toBe(false);
    });

    it('refuses to load a document of the old shape without a sowing day', () => {
      const { sownAt: _sownAt, ...withoutSowing } =
        plantInstancePersistenceMapper.toMongoDocument(
          PlantInstanceMother.create()
        );
      const oldShape = {
        ...withoutSowing,
        plantedAt: '2026-03-01T10:00:00.000Z'
      } as unknown as MongoPlantInstanceDocument;

      expect(() =>
        plantInstancePersistenceMapper.fromMongoDocument(oldShape)
      ).toThrow(InvalidArgumentException);
    });

    it('refuses to load a transplant earlier than the sowing day', () => {
      const doc = plantInstancePersistenceMapper.toMongoDocument(
        PlantInstanceMother.transplantedOn(['2026-03-02'], {
          sownAt: PlantInstanceMother.sownOn('2026-03-02')
        })
      );

      expect(() =>
        plantInstancePersistenceMapper.fromMongoDocument({
          ...doc,
          sownAt: '2026-03-03'
        })
      ).toThrow(InvalidArgumentException);
    });

    it('refuses to load a transplant day that differs from the latest move', () => {
      const doc = plantInstancePersistenceMapper.toMongoDocument(
        PlantInstanceMother.transplantedOn(['2026-04-01'])
      );

      expect(() =>
        plantInstancePersistenceMapper.fromMongoDocument({
          ...doc,
          transplantedAt: '2026-04-02'
        })
      ).toThrow(InvalidArgumentException);
    });
  });

  describe('end reason and end day in storage', () => {
    it('stores the end reason and the end day and reads them back', () => {
      const crop = PlantInstanceMother.removedWith(
        CropEndReason.HARVESTED,
        '2026-09-15'
      );

      const doc = plantInstancePersistenceMapper.toMongoDocument(crop);
      const restored = plantInstancePersistenceMapper.fromMongoDocument(doc);

      expect(doc.endReason).toBe('harvested');
      expect(doc.endedAt).toBe('2026-09-15');
      expect(restored.endReason).toBe(CropEndReason.HARVESTED);
      expect(restored.endedAt?.toString()).toBe('2026-09-15');
      expect(restored.toPrimitives()).toEqual(crop.toPrimitives());
    });

    it('stores neither key for a crop that has not ended', () => {
      const doc = plantInstancePersistenceMapper.toMongoDocument(
        PlantInstanceMother.create()
      );

      expect(doc).not.toHaveProperty('endReason');
      expect(doc).not.toHaveProperty('endedAt');
    });

    it('stores no end day for a crop removed by mistake', () => {
      const doc = plantInstancePersistenceMapper.toMongoDocument(
        PlantInstanceMother.removedWith(CropEndReason.MISTAKE)
      );

      expect(doc.endReason).toBe('mistake');
      expect(doc).not.toHaveProperty('endedAt');
    });

    it('stores neither key for a crop removed before end reasons existed', () => {
      const crop = PlantInstanceMother.legacyRemoved();

      const doc = plantInstancePersistenceMapper.toMongoDocument(crop);
      const restored = plantInstancePersistenceMapper.fromMongoDocument(doc);

      expect(doc).not.toHaveProperty('endReason');
      expect(doc).not.toHaveProperty('endedAt');
      expect(restored.toPrimitives()).not.toHaveProperty('endReason');
      expect(restored.toPrimitives()).not.toHaveProperty('endedAt');
    });

    it('reads a thinned crop stored before endedAt existed with the same content and writes no endedAt', () => {
      const crop = PlantInstanceMother.removedWith(CropEndReason.THINNED);
      const document = plantInstancePersistenceMapper.toMongoDocument(crop);
      delete document.endedAt;

      const restored =
        plantInstancePersistenceMapper.fromMongoDocument(document);

      expect(restored.endReason).toBe(CropEndReason.THINNED);
      expect(restored.endedAt).toBeUndefined();
      expect(
        plantInstancePersistenceMapper.toMongoDocument(restored)
      ).toStrictEqual(document);
    });
  });

  describe('bought seedlings in storage', () => {
    it('stores the planting day and the estimated flag and reads them back', () => {
      const crop = PlantInstanceMother.boughtSeedling({
        plantedAt: '2026-05-10',
        sownAt: '2026-03-25',
        sownAtEstimated: true
      });

      const doc = plantInstancePersistenceMapper.toMongoDocument(crop);
      const restored = plantInstancePersistenceMapper.fromMongoDocument(doc);

      expect(doc.boughtSeedling).toEqual({
        plantedAt: '2026-05-10',
        sownAtEstimated: true
      });
      expect(restored.toPrimitives()).toEqual(crop.toPrimitives());
    });

    it('stores no estimated flag for a recorded sowing day', () => {
      const crop = PlantInstanceMother.boughtSeedling({
        plantedAt: '2026-05-10',
        sownAt: '2026-03-25'
      });

      const doc = plantInstancePersistenceMapper.toMongoDocument(crop);

      expect(doc.boughtSeedling).toEqual({ plantedAt: '2026-05-10' });
      expect(doc.boughtSeedling).not.toHaveProperty('sownAtEstimated');
    });

    it('stores no bought-seedling key for a crop sown in place', () => {
      const doc = plantInstancePersistenceMapper.toMongoDocument(
        PlantInstanceMother.create()
      );

      expect(doc).not.toHaveProperty('boughtSeedling');
    });

    it('loads a document without the key as a crop sown in place', () => {
      const doc = plantInstancePersistenceMapper.toMongoDocument(
        PlantInstanceMother.create()
      );

      const restored = plantInstancePersistenceMapper.fromMongoDocument(doc);

      expect(restored.boughtSeedling).toBeUndefined();
      expect(restored.toPrimitives()).not.toHaveProperty('boughtSeedling');
    });
  });

  describe('arrivals in storage', () => {
    it.each([true, false])(
      'stores the arrival and reads it back, estimated: %s',
      (sownAtEstimated) => {
        const crop = PlantInstanceMother.arrived({
          sownAt: '2026-03-25',
          arrivedAt: '2026-05-12',
          sownAtEstimated
        });

        const doc = plantInstancePersistenceMapper.toMongoDocument(crop);

        expect(doc.arrival).toStrictEqual({
          arrivedAt: '2026-05-12',
          ...(sownAtEstimated && { sownAtEstimated: true })
        });
        expect(
          plantInstancePersistenceMapper.fromMongoDocument(doc).toPrimitives()
        ).toEqual(crop.toPrimitives());
      }
    );

    it('stores no arrival key for a crop that did not arrive', () => {
      const doc = plantInstancePersistenceMapper.toMongoDocument(
        PlantInstanceMother.create()
      );

      expect(doc).not.toHaveProperty('arrival');
    });
  });

  describe('plantInstanceDomainMapper', () => {
    it('maps PlantInstance to primitives', () => {
      const plant = PlantInstanceMother.create({
        position: new Coordinates(12, 34),
        variety: 'Cherokee Purple'
      });

      const primitives = plantInstanceDomainMapper.toPrimitives(plant);

      expect(primitives.id).toBe(plant.id);
      expect(primitives.position).toEqual({ x: 12, y: 34 });
      expect(primitives.variety).toBe('Cherokee Purple');
    });

    it('passes the history through to the primitives', () => {
      const crop = PlantInstanceMother.transplantedOn(['2026-04-01']);

      const primitives = plantInstanceDomainMapper.toPrimitives(crop);

      expect(primitives.transplants).toEqual(
        crop.transplants.map((entry) => entry.toPrimitives())
      );
      expect(primitives.transplantedAt).toBe('2026-04-01');
    });

    it('maps primitives back to PlantInstance', () => {
      const plant = PlantInstanceMother.create({
        position: new Coordinates(15, 25)
      });
      const primitives = plantInstanceDomainMapper.toPrimitives(plant);

      const restored = plantInstanceDomainMapper.fromPrimitives(primitives);

      expect(restored.id).toBe(plant.id);
      expect(restored.position?.x).toBe(15);
      expect(restored.position?.y).toBe(25);
    });
  });
});
