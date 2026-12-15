import { randomBedId } from '../../../../../../src/Contexts/Agro/Beds/domain/BedId.js';
import { PlantInstance } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/entities/PlantInstance.js';
import { CropEndReason } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/entities/types/CropEndReason.js';
import { CropGrowthStatus } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/entities/types/CropGrowthStatus.js';
import { PlantInstanceLifecycleStatus } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/entities/types/PlantLifecycleStatus.js';
import { randomPlantInstanceId } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/PlantInstanceId.js';
import { randomPlantId } from '../../../../../../src/Contexts/Agro/Plants/domain/PlantId.js';
import { randomUserId } from '../../../../../../src/Contexts/Auth/domain/UserId.js';
import {
  DomainConflictException,
  InvalidArgumentException
} from '../../../../../../src/Contexts/shared/domain/errors/index.js';
import { Metadata } from '../../../../../../src/Contexts/shared/domain/valueObject/Metadata.js';
import {
  CalendarDate,
  Coordinates
} from '../../../../../../src/shared/domain/value-objects/index.js';
import { domainErrorFields } from '../../../../../shared/domain/errors/domainErrorFields.js';
import { PlantInstanceMother } from '../mothers/PlantInstanceMother.js';
import { TransplantRecordMother } from '../mothers/TransplantRecordMother.js';
import { PlantInstanceScenarios } from '../scenarios/PlantInstanceScenarios.js';

describe('PlantInstance', () => {
  it('creates a valid plant instance aggregate root', () => {
    const id = randomPlantInstanceId();
    const userId = randomUserId();
    const bedId = randomBedId();
    const plantId = randomPlantId();
    const position = new Coordinates(10, 20);
    const metadata = Metadata.create('gardener');

    const plant = PlantInstance.create({
      id,
      userId,
      bedId,
      plantId,
      position,
      growthStatus: CropGrowthStatus.PLANTED,
      instanceStatus: PlantInstanceLifecycleStatus.ACTIVE,
      sownAt: CalendarDate.parse('2026-05-01', 'sownAt'),
      metadata,
      version: 0
    });

    expect(plant.id).toBe(id);
    expect(plant.userId).toBe(userId);
    expect(plant.bedId).toBe(bedId);
    expect(plant.plantId).toBe(plantId);
    expect(plant.position).toEqual(position);
    expect(plant.growthStatus).toBe(CropGrowthStatus.PLANTED);
    expect(plant.instanceStatus).toBe(PlantInstanceLifecycleStatus.ACTIVE);
    expect(plant.version).toBe(0);
    expect(plant.metadata).toBe(metadata);
    expect(plant.sownAt.toString()).toBe('2026-05-01');
    expect(plant.transplantedAt).toBeUndefined();
  });

  it('allows position to be undefined', () => {
    const plant = PlantInstanceMother.create({
      position: undefined
    });

    expect(plant.position).toBeUndefined();
  });

  it('throws when coordinates are negative', () => {
    expect(() =>
      PlantInstanceMother.create({
        position: new Coordinates(-1, 10)
      })
    ).toThrow(InvalidArgumentException);
  });

  it.each([
    [CropGrowthStatus.SEEDED, PlantInstanceScenarios.seeded],
    [CropGrowthStatus.PLANTED, PlantInstanceScenarios.planted],
    [CropGrowthStatus.GROWING, PlantInstanceScenarios.growing],
    [CropGrowthStatus.HARVESTED, PlantInstanceScenarios.harvested]
  ])('supports %s growth status', (expectedStatus, factory) => {
    const plant = factory();

    expect(plant.growthStatus).toBe(expectedStatus);
  });

  it('throws InvalidArgumentException when removedAt is provided for active instance', () => {
    expect(() =>
      PlantInstanceMother.create({
        instanceStatus: PlantInstanceLifecycleStatus.ACTIVE,
        removedAt: new Date()
      })
    ).toThrow(InvalidArgumentException);
  });

  it('allows removedAt when instanceStatus is REMOVED', () => {
    const removalDate = new Date('2026-06-01T12:00:00.000Z');

    const plant = PlantInstanceMother.create({
      instanceStatus: PlantInstanceLifecycleStatus.REMOVED,
      removedAt: removalDate
    });

    expect(plant.instanceStatus).toBe(PlantInstanceLifecycleStatus.REMOVED);
    expect(plant.removedAt).toEqual(removalDate);
  });

  it('updates editable details and touches metadata when fields change', () => {
    const plant = PlantInstanceMother.create({
      variety: 'Old Variety',
      notes: 'Old Note',
      growthStatus: CropGrowthStatus.PLANTED
    });
    const updateTime = new Date('2026-06-15T15:00:00.000Z');

    plant.updateDetails(
      {
        variety: 'New Variety',
        notes: 'New Note',
        growthStatus: CropGrowthStatus.GROWING
      },
      'updater-user',
      updateTime
    );

    expect(plant.variety).toBe('New Variety');
    expect(plant.notes).toBe('New Note');
    expect(plant.growthStatus).toBe(CropGrowthStatus.GROWING);
    expect(plant.metadata.updatedBy).toBe('updater-user');
    expect(plant.metadata.updatedAt).toEqual(updateTime);
  });

  it('clears variety and notes when they are set to null', () => {
    const plant = PlantInstanceMother.create({
      variety: 'Roma',
      notes: 'Near the edge'
    });

    plant.updateDetails({ variety: null, notes: null }, 'updater-user');

    expect(plant.variety).toBeUndefined();
    expect(plant.notes).toBeUndefined();
    expect('variety' in plant.toPrimitives()).toBe(false);
    expect('notes' in plant.toPrimitives()).toBe(false);
  });

  it('keeps variety and notes when they are absent from the changes', () => {
    const plant = PlantInstanceMother.create({
      variety: 'Roma',
      notes: 'Near the edge'
    });

    plant.updateDetails(
      { growthStatus: CropGrowthStatus.GROWING },
      'updater-user'
    );

    expect(plant.variety).toBe('Roma');
    expect(plant.notes).toBe('Near the edge');
  });

  it('does not touch metadata when updateDetails has no state changes', () => {
    const initialMetadata = Metadata.create('gardener');
    const plant = PlantInstanceMother.create({
      variety: 'Roma',
      notes: 'Planted near edges',
      growthStatus: CropGrowthStatus.PLANTED,
      metadata: initialMetadata
    });

    plant.updateDetails(
      {
        variety: 'Roma',
        notes: 'Planted near edges',
        growthStatus: CropGrowthStatus.PLANTED
      },
      'updater-user',
      new Date('2026-07-01T10:00:00.000Z')
    );

    expect(plant.metadata.updatedBy).toBe(initialMetadata.updatedBy);
    expect(plant.metadata.updatedAt).toEqual(initialMetadata.updatedAt);
  });

  it('moves to new position and updates metadata', () => {
    const plant = PlantInstanceMother.atPosition(10, 20);
    const newPosition = new Coordinates(30, 40);
    const moveTime = new Date('2026-06-20T10:00:00.000Z');

    plant.moveTo(newPosition, 'mover-user', moveTime);

    expect(plant.position).toEqual(newPosition);
    expect(plant.metadata.updatedBy).toBe('mover-user');
    expect(plant.metadata.updatedAt).toEqual(moveTime);
  });

  it('does not touch metadata when moving to identical coordinates', () => {
    const initialMetadata = Metadata.create('gardener');
    const plant = PlantInstanceMother.create({
      position: new Coordinates(15, 25),
      metadata: initialMetadata
    });

    plant.moveTo(
      new Coordinates(15, 25),
      'mover-user',
      new Date('2026-06-20T10:00:00.000Z')
    );

    expect(plant.metadata.updatedBy).toBe(initialMetadata.updatedBy);
    expect(plant.metadata.updatedAt).toEqual(initialMetadata.updatedAt);
  });

  it('throws InvalidArgumentException when moving to negative coordinates', () => {
    const plant = PlantInstanceMother.atPosition(10, 20);

    expect(() => plant.moveTo(new Coordinates(-5, 10), 'mover-user')).toThrow(
      InvalidArgumentException
    );
  });

  it('marks active instance as removed', () => {
    const plant = PlantInstanceMother.create({
      instanceStatus: PlantInstanceLifecycleStatus.ACTIVE
    });
    const removalTime = new Date('2026-06-30T10:00:00.000Z');

    plant.markAsRemoved(
      { reason: CropEndReason.MISTAKE },
      'remover-user',
      removalTime
    );

    expect(plant.instanceStatus).toBe(PlantInstanceLifecycleStatus.REMOVED);
    expect(plant.removedAt).toEqual(removalTime);
    expect(plant.metadata.updatedBy).toBe('remover-user');
    expect(plant.metadata.updatedAt).toEqual(removalTime);
  });

  it('throws DomainConflictException when marking an already removed instance as removed', () => {
    const plant = PlantInstanceMother.create({
      instanceStatus: PlantInstanceLifecycleStatus.REMOVED,
      removedAt: new Date()
    });

    expect(() =>
      plant.markAsRemoved({ reason: CropEndReason.MISTAKE }, 'remover-user')
    ).toThrow(DomainConflictException);
  });

  it('omits optional undefined properties when serialized to primitives', () => {
    const plant = PlantInstanceMother.create({
      position: undefined,
      variety: undefined,
      notes: undefined,
      removedAt: undefined
    });

    const primitives = plant.toPrimitives();

    expect('position' in primitives).toBe(false);
    expect('variety' in primitives).toBe(false);
    expect('notes' in primitives).toBe(false);
    expect('removedAt' in primitives).toBe(false);
    expect(primitives.version).toBe(0);
    expect(primitives.metadata).toBeDefined();
  });

  it('preserves full state across serialization and deserialization', () => {
    const original = PlantInstanceMother.create({
      position: new Coordinates(25, 35),
      variety: 'Cherry Roma',
      notes: 'Thriving in full sun',
      instanceStatus: PlantInstanceLifecycleStatus.REMOVED,
      removedAt: new Date('2026-08-01T12:00:00.000Z')
    });

    const primitives = original.toPrimitives();
    const restored = PlantInstance.fromPrimitives(primitives);

    expect(restored.toPrimitives()).toEqual(primitives);
  });

  describe('living crop', () => {
    it.each([
      CropGrowthStatus.SEEDED,
      CropGrowthStatus.PLANTED,
      CropGrowthStatus.GROWING
    ])('counts an active %s crop as living', (growthStatus) => {
      expect(
        PlantInstanceMother.withGrowthStatus(growthStatus).isLiving()
      ).toBe(true);
    });

    it.each([CropGrowthStatus.HARVESTED, CropGrowthStatus.DEAD])(
      'does not count an active %s crop as living',
      (growthStatus) => {
        expect(
          PlantInstanceMother.withGrowthStatus(growthStatus).isLiving()
        ).toBe(false);
      }
    );

    it.each(Object.values(CropGrowthStatus))(
      'does not count a removed %s crop as living',
      (growthStatus) => {
        expect(PlantInstanceMother.removed(growthStatus).isLiving()).toBe(
          false
        );
      }
    );

    it('counts a dead crop set back to growing as living again', () => {
      const crop = PlantInstanceMother.withGrowthStatus(CropGrowthStatus.DEAD);

      crop.updateDetails(
        { growthStatus: CropGrowthStatus.GROWING },
        'gardener'
      );

      expect(crop.isLiving()).toBe(true);
    });
  });

  describe('sowing and transplant days', () => {
    const day = (value: string): CalendarDate =>
      CalendarDate.parse(value, 'sownAt');
    const initialMetadata = (): Metadata =>
      Metadata.fromPrimitives({
        createdAt: new Date('2026-03-01T00:00:00.000Z'),
        createdBy: 'gardener',
        updatedAt: new Date('2026-03-01T00:00:00.000Z'),
        updatedBy: 'gardener'
      });
    const AT = new Date('2026-06-15T15:00:00.000Z');

    it('serialises the sowing day as a calendar day without transplant or planting keys', () => {
      const primitives = PlantInstanceMother.create({
        sownAt: day('2026-03-01')
      }).toPrimitives();

      expect(primitives.sownAt).toBe('2026-03-01');
      expect('transplantedAt' in primitives).toBe(false);
      expect('plantedAt' in primitives).toBe(false);
    });

    it('accepts a transplant on the sowing day and keeps it across serialisation', () => {
      const primitives = PlantInstanceMother.transplantedOn(['2026-03-01'], {
        sownAt: day('2026-03-01')
      }).toPrimitives();

      const restored = PlantInstance.fromPrimitives(primitives);

      expect(restored.transplantedAt?.toString()).toBe('2026-03-01');
      expect(restored.toPrimitives()).toEqual(primitives);
    });

    it('refuses a transplant earlier than the sowing day', () => {
      expect(() =>
        PlantInstanceMother.transplantedOn(['2026-03-01'], {
          sownAt: day('2026-03-02')
        })
      ).toThrow(InvalidArgumentException);
    });

    it('corrects the sowing day and refreshes the audit data', () => {
      const plant = PlantInstanceMother.create({
        sownAt: day('2026-03-10'),
        metadata: initialMetadata()
      });

      plant.updateDetails({ sownAt: day('2026-03-01') }, 'editor', AT);

      expect(plant.sownAt.toString()).toBe('2026-03-01');
      expect(plant.metadata.updatedAt).toEqual(AT);
      expect(plant.metadata.updatedBy).toBe('editor');
    });

    it('leaves the crop untouched when the same sowing day is sent', () => {
      const metadata = initialMetadata();
      const plant = PlantInstanceMother.create({
        sownAt: day('2026-03-10'),
        metadata
      });

      plant.updateDetails({ sownAt: day('2026-03-10') }, 'editor', AT);

      expect(plant.metadata.updatedAt).toEqual(metadata.updatedAt);
      expect(plant.metadata.updatedBy).toBe(metadata.updatedBy);
    });

    it('accepts a planned sowing day in the future', () => {
      const plant = PlantInstanceMother.create({ sownAt: day('2026-03-10') });

      plant.updateDetails({ sownAt: day('2026-12-31') }, 'editor', AT);

      expect(plant.sownAt.toString()).toBe('2026-12-31');
    });

    it('refreshes the audit data once when the sowing day and the growth status change together', () => {
      const plant = PlantInstanceMother.create({
        sownAt: day('2026-03-10'),
        growthStatus: CropGrowthStatus.SEEDED,
        metadata: initialMetadata()
      });

      plant.updateDetails(
        { sownAt: day('2026-03-01'), growthStatus: CropGrowthStatus.GROWING },
        'editor',
        AT
      );

      expect(plant.sownAt.toString()).toBe('2026-03-01');
      expect(plant.growthStatus).toBe(CropGrowthStatus.GROWING);
      expect(plant.metadata.updatedAt).toEqual(AT);
    });

    it('refuses a sowing day later than the transplant and keeps the crop unchanged', () => {
      const plant = PlantInstanceMother.transplantedOn(['2026-04-01'], {
        sownAt: day('2026-03-01'),
        metadata: initialMetadata()
      });
      const before = plant.toPrimitives();

      expect(() =>
        plant.updateDetails({ sownAt: day('2026-04-02') }, 'editor', AT)
      ).toThrow(InvalidArgumentException);
      expect(plant.toPrimitives()).toEqual(before);
    });

    it('accepts a sowing day equal to the transplant', () => {
      const plant = PlantInstanceMother.transplantedOn(['2026-04-01'], {
        sownAt: day('2026-03-01')
      });

      plant.updateDetails({ sownAt: day('2026-04-01') }, 'editor', AT);

      expect(plant.sownAt.toString()).toBe('2026-04-01');
    });

    it('refuses a sowing day later than the first transplant even when it is before the latest one', () => {
      const plant = PlantInstanceMother.transplantedOn(
        ['2026-04-01', '2026-05-01'],
        { sownAt: day('2026-03-01') }
      );

      expect(
        domainErrorFields(() =>
          plant.updateDetails({ sownAt: day('2026-04-10') }, 'editor', AT)
        )
      ).toContain('sownAt');
    });

    it('accepts a sowing day on the first transplant of several', () => {
      const plant = PlantInstanceMother.transplantedOn(
        ['2026-04-01', '2026-05-01'],
        { sownAt: day('2026-03-01') }
      );

      plant.updateDetails({ sownAt: day('2026-04-01') }, 'editor', AT);

      expect(plant.sownAt.toString()).toBe('2026-04-01');
    });

    it('does not bound the sowing day of a crop that was never transplanted', () => {
      const plant = PlantInstanceMother.create({ sownAt: day('2026-03-01') });

      plant.updateDetails({ sownAt: day('2027-01-01') }, 'editor', AT);

      expect(plant.sownAt.toString()).toBe('2027-01-01');
    });
  });

  describe('transplant history', () => {
    const day = (value: string): CalendarDate =>
      CalendarDate.parse(value, 'transplantedAt');

    it('has no history and no transplant day while never transplanted', () => {
      const plant = PlantInstanceMother.create();

      expect(plant.transplants).toEqual([]);
      expect(plant.transplantedAt).toBeUndefined();
      expect('transplants' in plant.toPrimitives()).toBe(false);
      expect('transplantedAt' in plant.toPrimitives()).toBe(false);
    });

    it('derives the transplant day from the latest move', () => {
      const plant = PlantInstanceMother.transplantedOn([
        '2026-04-01',
        '2026-04-20'
      ]);

      expect(plant.transplantedAt?.toString()).toBe('2026-04-20');
      expect(plant.toPrimitives().transplantedAt).toBe('2026-04-20');
    });

    it('lists the moves oldest first and serialises them', () => {
      const plant = PlantInstanceMother.transplantedOn([
        '2026-04-01',
        '2026-04-20'
      ]);

      expect(
        plant.transplants.map((entry) => entry.transplantedAt.toString())
      ).toEqual(['2026-04-01', '2026-04-20']);
      expect(plant.toPrimitives().transplants).toEqual(
        plant.transplants.map((entry) => entry.toPrimitives())
      );
    });

    it('returns a copy of the history', () => {
      const plant = PlantInstanceMother.transplantedOn(['2026-04-01']);

      const history = plant.transplants;
      history.pop();

      expect(plant.transplants).toHaveLength(1);
    });

    it('accepts several moves on the same day in the order they were recorded', () => {
      const plant = PlantInstanceMother.transplantedOn([
        '2026-04-15',
        '2026-04-15'
      ]);

      expect(plant.transplants).toHaveLength(2);
      expect(plant.transplantedAt?.toString()).toBe('2026-04-15');
    });

    it('refuses moves out of day order', () => {
      expect(() =>
        PlantInstanceMother.transplantedOn(['2026-04-20', '2026-04-01'])
      ).toThrow(InvalidArgumentException);
    });

    it('refuses a history whose moves do not follow on from each other', () => {
      const bedId = randomBedId();

      expect(() =>
        PlantInstanceMother.create({
          bedId,
          transplants: [
            TransplantRecordMother.between(
              randomBedId(),
              randomBedId(),
              '2026-04-01'
            ),
            TransplantRecordMother.between(randomBedId(), bedId, '2026-04-20')
          ]
        })
      ).toThrow(InvalidArgumentException);
    });

    it('refuses a history that does not end in the crop bed', () => {
      expect(() =>
        PlantInstanceMother.create({
          bedId: randomBedId(),
          transplants: [TransplantRecordMother.create()]
        })
      ).toThrow(InvalidArgumentException);
    });

    it('round-trips the history through primitives', () => {
      const primitives = PlantInstanceMother.transplantedOn([
        '2026-04-01',
        '2026-04-20'
      ]).toPrimitives();

      expect(PlantInstance.fromPrimitives(primitives).toPrimitives()).toEqual(
        primitives
      );
    });

    it('refuses stored primitives whose transplant day differs from the latest move', () => {
      const primitives = PlantInstanceMother.transplantedOn([
        '2026-04-01'
      ]).toPrimitives();

      expect(() =>
        PlantInstance.fromPrimitives({
          ...primitives,
          transplantedAt: '2026-04-02'
        })
      ).toThrow(InvalidArgumentException);
    });

    it('refuses stored primitives with a transplant day but no history', () => {
      const primitives = PlantInstanceMother.create().toPrimitives();

      expect(() =>
        PlantInstance.fromPrimitives({
          ...primitives,
          transplantedAt: day('2026-04-02').toString()
        })
      ).toThrow(InvalidArgumentException);
    });
  });
});
