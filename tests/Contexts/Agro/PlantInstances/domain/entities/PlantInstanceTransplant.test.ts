import { randomUUID } from 'node:crypto';

import { randomBedId } from '../../../../../../src/Contexts/Agro/Beds/domain/BedId.js';
import type { BedType } from '../../../../../../src/Contexts/Agro/Beds/domain/valueObjects/BedType.js';
import type { PlantInstance } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/entities/PlantInstance.js';
import {
  CropGrowthStatus,
  type CropSite,
  type CropTransplant,
  PlantInstanceLifecycleStatus
} from '../../../../../../src/Contexts/Agro/PlantInstances/domain/entities/types/index.js';
import { PlantInstanceTransplanted } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/events/index.js';
import {
  DomainConflictException,
  DomainException,
  InvalidArgumentException
} from '../../../../../../src/Contexts/shared/domain/errors/index.js';
import {
  CalendarDate,
  Coordinates
} from '../../../../../../src/shared/domain/value-objects/index.js';
import { domainErrorFields } from '../../../../../shared/domain/errors/domainErrorFields.js';
import { PlantInstanceMother } from '../mothers/PlantInstanceMother.js';

const AT = new Date('2026-04-15T10:00:00.000Z');

const day = (value: string): CalendarDate =>
  CalendarDate.parse(value, 'transplantedAt');

const currentSiteOf = (crop: PlantInstance): CropSite => ({
  bedId: crop.bedId,
  locationId: randomUUID()
});

const targetSite = (bedType?: BedType): CropSite => ({
  bedId: randomBedId(),
  locationId: randomUUID(),
  ...(bedType !== undefined && { bedType })
});

const moveOf = (
  crop: PlantInstance,
  overrides: Partial<CropTransplant> = {}
): CropTransplant => ({
  from: currentSiteOf(crop),
  to: targetSite('raised_bed'),
  position: new Coordinates(20, 30),
  on: day('2026-04-15'),
  ...overrides
});

describe('the moves of a crop on one day', () => {
  it.each<[string, string[], number]>([
    ['never moved', [], 0],
    ['moved once that day', ['2026-04-15'], 1],
    ['moved twice that day', ['2026-04-15', '2026-04-15'], 2],
    ['moved also on other days', ['2026-04-14', '2026-04-15', '2026-04-16'], 1],
    ['moved only on other days', ['2026-04-14', '2026-04-16'], 0]
  ])('are counted for a crop that %s', (_case, days, count) => {
    const beds = [randomBedId(), ...days.map(() => randomBedId())];
    const crop = PlantInstanceMother.withTransplants(beds, days);

    expect(crop.movesOn(day('2026-04-15'))).toBe(count);
  });
});

describe('PlantInstance transplantTo', () => {
  describe('a successful move', () => {
    it('takes the target bed and position and keeps the crop identity and details', () => {
      const crop = PlantInstanceMother.create({
        variety: 'Cherry',
        notes: 'From saved seed'
      });
      const before = crop.toPrimitives();
      const move = moveOf(crop);

      crop.transplantTo(move, 'gardener', AT);

      expect(crop.id).toBe(before.id);
      expect(crop.plantId).toBe(before.plantId);
      expect(crop.bedId).toBe(move.to.bedId);
      expect(crop.position).toEqual(move.position);
      expect(crop.sownAt.toString()).toBe(before.sownAt);
      expect(crop.variety).toBe('Cherry');
      expect(crop.notes).toBe('From saved seed');
    });

    it('removes the position when none is given', () => {
      const crop = PlantInstanceMother.create();

      crop.transplantTo(moveOf(crop, { position: undefined }), 'gardener', AT);

      expect(crop.position).toBeUndefined();
      expect('position' in crop.toPrimitives()).toBe(false);
    });

    it('records the move with both beds and both locations', () => {
      const crop = PlantInstanceMother.create();
      const move = moveOf(crop);

      crop.transplantTo(move, 'gardener', AT);

      expect(crop.transplants.map((entry) => entry.toPrimitives())).toEqual([
        {
          transplantedAt: '2026-04-15',
          fromBedId: move.from.bedId,
          fromLocationId: move.from.locationId,
          toBedId: move.to.bedId,
          toLocationId: move.to.locationId
        }
      ]);
      expect(crop.transplantedAt?.toString()).toBe('2026-04-15');
    });

    it('records a move between beds without a location', () => {
      const crop = PlantInstanceMother.create();

      crop.transplantTo(
        moveOf(crop, {
          from: { bedId: crop.bedId },
          to: { bedId: randomBedId() }
        }),
        'gardener',
        AT
      );

      const [entry] = crop.transplants.map((record) => record.toPrimitives());
      expect(entry).not.toHaveProperty('fromLocationId');
      expect(entry).not.toHaveProperty('toLocationId');
    });

    it.each<[CropGrowthStatus, BedType | undefined, CropGrowthStatus]>([
      [CropGrowthStatus.SEEDED, 'raised_bed', CropGrowthStatus.PLANTED],
      [CropGrowthStatus.SEEDED, undefined, CropGrowthStatus.PLANTED],
      [CropGrowthStatus.SEEDED, 'seedbed', CropGrowthStatus.SEEDED],
      [CropGrowthStatus.GROWING, 'in_ground', CropGrowthStatus.GROWING]
    ])(
      'a %s crop moved into a %s bed becomes %s',
      (current, bedType, expected) => {
        const crop = PlantInstanceMother.create({ growthStatus: current });

        crop.transplantTo(
          moveOf(crop, { to: targetSite(bedType) }),
          'gardener',
          AT
        );

        expect(crop.growthStatus).toBe(expected);
      }
    );

    it('refreshes the audit data', () => {
      const crop = PlantInstanceMother.create();

      crop.transplantTo(moveOf(crop), 'mover', AT);

      expect(crop.metadata.updatedAt).toEqual(AT);
      expect(crop.metadata.updatedBy).toBe('mover');
    });

    it('accepts a move on the sowing day', () => {
      const crop = PlantInstanceMother.create({
        sownAt: PlantInstanceMother.sownOn('2026-04-15')
      });

      crop.transplantTo(
        moveOf(crop, { on: day('2026-04-15') }),
        'gardener',
        AT
      );

      expect(crop.transplantedAt?.toString()).toBe('2026-04-15');
    });

    it('appends a second move on the same day as the latest one after it', () => {
      const crop = PlantInstanceMother.transplantedOn(['2026-04-15']);
      const move = moveOf(crop, { on: day('2026-04-15') });

      crop.transplantTo(move, 'gardener', AT);

      expect(crop.transplants).toHaveLength(2);
      expect(crop.transplants.at(-1)?.toBedId).toBe(move.to.bedId);
    });

    it('records exactly one transplanted event with the move', () => {
      const crop = PlantInstanceMother.create();
      const move = moveOf(crop);

      crop.transplantTo(move, 'mover', AT);

      const events = crop.pullDomainEvents();
      expect(events).toHaveLength(1);
      expect(events[0]).toBeInstanceOf(PlantInstanceTransplanted);
      expect(events[0]?.aggregateId).toBe(crop.id);
      expect(events[0]?.payload).toEqual({
        plantInstanceId: crop.id,
        ownerId: crop.userId,
        fromBedId: move.from.bedId,
        toBedId: move.to.bedId,
        toSeedbed: false,
        transplantedAt: '2026-04-15',
        transplantedBy: 'mover'
      });
    });

    it.each<[BedType | undefined, boolean]>([
      ['seedbed', true],
      ['container', false],
      ['raised_bed', false],
      ['in_ground', false],
      [undefined, false]
    ])(
      'records toSeedbed: %s when moving to a %s',
      (targetType, expectedToSeedbed) => {
        const crop = PlantInstanceMother.create();
        const move = moveOf(crop, { to: targetSite(targetType) });

        crop.transplantTo(move, 'mover', AT);

        const [event] = crop.pullDomainEvents();
        expect(event).toBeInstanceOf(PlantInstanceTransplanted);
        expect((event as PlantInstanceTransplanted).payload.toSeedbed).toBe(
          expectedToSeedbed
        );
      }
    );
  });

  describe('a refused move', () => {
    const refusalOf = (
      crop: PlantInstance,
      move: CropTransplant
    ): DomainException => {
      const before = crop.toPrimitives();
      let refusal: unknown;

      try {
        crop.transplantTo(move, 'gardener', AT);
      } catch (error) {
        refusal = error;
      }

      expect(crop.toPrimitives()).toEqual(before);
      expect(crop.pullDomainEvents()).toEqual([]);
      expect(refusal).toBeInstanceOf(DomainException);

      return refusal as DomainException;
    };

    const fieldsOf = (refusal: DomainException): string[] =>
      Object.keys(refusal.errors ?? {});

    it('refuses a removed crop as a conflict', () => {
      const crop = PlantInstanceMother.create({
        instanceStatus: PlantInstanceLifecycleStatus.REMOVED,
        removedAt: new Date('2026-04-01T00:00:00.000Z')
      });

      expect(refusalOf(crop, moveOf(crop))).toBeInstanceOf(
        DomainConflictException
      );
    });

    it('refuses an origin that is not the crop bed', () => {
      const crop = PlantInstanceMother.create();

      expect(
        refusalOf(crop, moveOf(crop, { from: { bedId: randomBedId() } }))
      ).toBeInstanceOf(InvalidArgumentException);
    });

    it('refuses the crop current bed as target, naming the bed', () => {
      const crop = PlantInstanceMother.create();

      expect(
        fieldsOf(refusalOf(crop, moveOf(crop, { to: { bedId: crop.bedId } })))
      ).toContain('bedId');
    });

    it('refuses a harvested crop as a conflict', () => {
      const crop = PlantInstanceMother.create({
        growthStatus: CropGrowthStatus.HARVESTED
      });

      expect(refusalOf(crop, moveOf(crop))).toBeInstanceOf(
        DomainConflictException
      );
    });

    it('refuses a dead crop as a conflict naming its status', () => {
      const crop = PlantInstanceMother.withGrowthStatus(CropGrowthStatus.DEAD);
      const refusal = refusalOf(crop, moveOf(crop));

      expect(refusal).toBeInstanceOf(DomainConflictException);
      expect(refusal.message).toContain('dead');
    });

    it('refuses a day before the sowing day, naming the day', () => {
      const crop = PlantInstanceMother.create({
        sownAt: PlantInstanceMother.sownOn('2026-04-16')
      });

      expect(
        fieldsOf(refusalOf(crop, moveOf(crop, { on: day('2026-04-15') })))
      ).toContain('transplantedAt');
    });

    it('refuses a day before the latest move, naming the day', () => {
      const crop = PlantInstanceMother.transplantedOn(['2026-04-20']);

      expect(
        fieldsOf(refusalOf(crop, moveOf(crop, { on: day('2026-04-19') })))
      ).toContain('transplantedAt');
    });

    it('refuses a negative position', () => {
      const crop = PlantInstanceMother.create();

      expect(
        refusalOf(crop, moveOf(crop, { position: new Coordinates(-1, 10) }))
      ).toBeInstanceOf(InvalidArgumentException);
    });

    it('checks a removed crop before the target bed', () => {
      const crop = PlantInstanceMother.create({
        instanceStatus: PlantInstanceLifecycleStatus.REMOVED,
        removedAt: new Date('2026-04-01T00:00:00.000Z')
      });

      expect(
        refusalOf(crop, moveOf(crop, { to: { bedId: crop.bedId } }))
      ).toBeInstanceOf(DomainConflictException);
    });

    it('checks the target bed before the harvest and the day', () => {
      const crop = PlantInstanceMother.create({
        growthStatus: CropGrowthStatus.HARVESTED,
        sownAt: PlantInstanceMother.sownOn('2026-05-01')
      });

      expect(
        fieldsOf(
          refusalOf(
            crop,
            moveOf(crop, { to: { bedId: crop.bedId }, on: day('2026-04-01') })
          )
        )
      ).toContain('bedId');
    });

    it('checks the harvest before the day', () => {
      const crop = PlantInstanceMother.create({
        growthStatus: CropGrowthStatus.HARVESTED,
        sownAt: PlantInstanceMother.sownOn('2026-05-01')
      });

      expect(
        refusalOf(crop, moveOf(crop, { on: day('2026-04-01') }))
      ).toBeInstanceOf(DomainConflictException);
    });
  });

  describe('a bought seedling', () => {
    const seedling = (): PlantInstance =>
      PlantInstanceMother.boughtSeedling({
        plantedAt: '2026-04-15',
        sownAt: '2026-03-01'
      });

    it('refuses a move before the planting day, naming the day', () => {
      const crop = seedling();
      const before = crop.toPrimitives();

      expect(
        domainErrorFields(() =>
          crop.transplantTo(
            moveOf(crop, { on: day('2026-04-14') }),
            'gardener',
            AT
          )
        )
      ).toEqual(['transplantedAt']);
      expect(crop.toPrimitives()).toEqual(before);
    });

    it('accepts a move on the planting day', () => {
      const crop = seedling();
      const move = moveOf(crop, { on: day('2026-04-15') });

      crop.transplantTo(move, 'gardener', AT);

      expect(crop.bedId).toBe(move.to.bedId);
      expect(crop.transplantedAt?.toString()).toBe('2026-04-15');
    });
  });
});
