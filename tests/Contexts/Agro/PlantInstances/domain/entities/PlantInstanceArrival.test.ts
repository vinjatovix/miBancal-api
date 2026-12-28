import { randomBedId } from '../../../../../../src/Contexts/Agro/Beds/domain/BedId.js';
import { PlantInstance } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/entities/PlantInstance.js';
import {
  CropEndReason,
  CropGrowthStatus,
  type CropHandover,
  PlantInstanceLifecycleStatus,
  type PlantInstanceProps
} from '../../../../../../src/Contexts/Agro/PlantInstances/domain/entities/types/index.js';
import { createHoleId } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/HoleId.js';
import { randomSeedLotId } from '../../../../../../src/Contexts/Agro/SeedLots/domain/SeedLotId.js';
import { randomUserId } from '../../../../../../src/Contexts/Auth/domain/UserId.js';
import {
  DomainConflictException,
  InvalidArgumentException
} from '../../../../../../src/Contexts/shared/domain/errors/index.js';
import {
  CalendarDate,
  Coordinates
} from '../../../../../../src/shared/domain/value-objects/index.js';
import { domainErrorFields } from '../../../../../shared/domain/errors/domainErrorFields.js';
import { random } from '../../../../shared/fixtures/random.js';
import { PlantInstanceMother } from '../mothers/PlantInstanceMother.js';

const SOWN = '2026-03-10';
const ARRIVED = '2026-05-12';
const AT = new Date('2026-05-15T18:00:00.000Z');

const day = (value: string): CalendarDate => CalendarDate.parse(value, 'day');

const arrivedCrop = (
  overrides: Partial<PlantInstanceProps> = {},
  sownAtEstimated = false
): PlantInstance =>
  PlantInstanceMother.arrived(
    { sownAt: SOWN, arrivedAt: ARRIVED, sownAtEstimated },
    overrides
  );

describe('PlantInstance that arrived with a handover', () => {
  describe('state', () => {
    it('round-trips the arrival through primitives', () => {
      const primitives = arrivedCrop({}, true).toPrimitives();

      expect(primitives.arrival).toStrictEqual({
        arrivedAt: ARRIVED,
        sownAtEstimated: true
      });
      expect(PlantInstance.fromPrimitives(primitives).toPrimitives()).toEqual(
        primitives
      );
    });

    it('has no arrival key on a crop that did not arrive', () => {
      const crop = PlantInstanceMother.create();

      expect(crop.arrival).toBeUndefined();
      expect(crop.toPrimitives()).not.toHaveProperty('arrival');
    });

    it.each([
      ['a seed lot', { seedLotId: randomSeedLotId() }, 'seedLotId'],
      ['a sowing hole', { holeId: createHoleId(random.uuid()) }, 'holeId'],
      [
        'a bought seedling record',
        { boughtSeedling: PlantInstanceMother.seedlingRecord(ARRIVED) },
        'boughtSeedling'
      ]
    ])('refuses %s', (_case, source, field) => {
      expect(domainErrorFields(() => arrivedCrop(source))).toEqual([field]);
    });

    it('refuses a sowing day after the arrival', () => {
      expect(
        domainErrorFields(() =>
          PlantInstanceMother.arrived({
            sownAt: '2026-05-13',
            arrivedAt: ARRIVED
          })
        )
      ).toEqual(['sownAt']);
    });

    it('refuses an arrival after the first transplant', () => {
      expect(
        domainErrorFields(() =>
          PlantInstanceMother.transplantedOn(['2026-05-11'], {
            sownAt: PlantInstanceMother.sownOn(SOWN),
            arrival: PlantInstanceMother.arrivalRecord(ARRIVED)
          })
        )
      ).toEqual(['arrival.arrivedAt']);
    });

    it('accepts the sowing, the arrival and a transplant on one day', () => {
      expect(() =>
        PlantInstanceMother.transplantedOn([ARRIVED], {
          sownAt: PlantInstanceMother.sownOn(ARRIVED),
          arrival: PlantInstanceMother.arrivalRecord(ARRIVED)
        })
      ).not.toThrow();
    });
  });

  describe('its stays', () => {
    it('counts in its bed from the arrival and not from the sowing', () => {
      const bedId = randomBedId();
      const crop = arrivedCrop({ bedId });

      expect(
        crop
          .residences()
          .map(({ from, ...rest }) => [rest.bedId, from.toString()])
      ).toEqual([[bedId, ARRIVED]]);
      expect(crop.bedOn(day('2026-05-11'))).toBeUndefined();
      expect(crop.bedOn(day(ARRIVED))).toBe(bedId);
      expect(crop.grewIn(bedId, day('2026-04-01'))).toBe(false);
      expect(crop.grewIn(bedId, day(ARRIVED))).toBe(true);
    });

    it('ends a stay that starts on the arrival', () => {
      const [stay] = arrivedCrop(
        PlantInstanceMother.ending(CropEndReason.HARVESTED)
      ).endedStays();

      expect(stay?.enteredAt.toString()).toBe(ARRIVED);
    });

    it('has no stay in the first bed when it is transplanted on the day it arrived', () => {
      const [firstBed, secondBed] = [randomBedId(), randomBedId()];
      const crop = PlantInstanceMother.withTransplants(
        [firstBed, secondBed],
        [ARRIVED],
        {
          sownAt: PlantInstanceMother.sownOn(SOWN),
          arrival: PlantInstanceMother.arrivalRecord(ARRIVED)
        }
      );

      expect(crop.endedStays()).toEqual([]);
      expect(crop.residences().map(({ bedId }) => bedId)).toEqual([secondBed]);
      expect(crop.bedOn(day('2026-05-11'))).toBeUndefined();
    });

    it('cannot be transplanted before it arrived', () => {
      const crop = arrivedCrop();
      const move = (): void =>
        crop.transplantTo(
          {
            from: { bedId: crop.bedId },
            to: { bedId: randomBedId() },
            position: undefined,
            on: day('2026-05-11')
          },
          'gardener',
          AT
        );

      expect(move).toThrow(/arrival/);
      expect(domainErrorFields(move)).toEqual(['transplantedAt']);
    });

    it('gives a copy that did not arrive', () => {
      const copy = arrivedCrop({}, true).sowCopyIn(
        { id: random.uuid(), bedId: random.uuid() },
        day('2026-06-01'),
        'gardener',
        AT
      );

      expect(copy.toPrimitives()).not.toHaveProperty('arrival');
    });
  });

  describe('its corrections', () => {
    it('loses the estimated mark and keeps the arrival day when the sowing day changes', () => {
      const crop = arrivedCrop({}, true);

      crop.updateDetails({ sownAt: day('2026-03-20') }, 'gardener', AT);

      expect(crop.toPrimitives()).toMatchObject({ sownAt: '2026-03-20' });
      expect(crop.toPrimitives().arrival).toStrictEqual({ arrivedAt: ARRIVED });
    });

    it.each([
      ['the sowing day that it already has', { sownAt: day(SOWN) }],
      ['a cleared seed lot', { seedLotId: null }],
      ['a cleared bought seedling', { boughtSeedling: null }]
    ])('changes nothing with %s', (_case, changes) => {
      const crop = arrivedCrop({}, true);
      const before = crop.toPrimitives();

      crop.updateDetails(changes, 'gardener', AT);

      expect(crop.toPrimitives()).toEqual(before);
    });

    it('keeps the mark when another detail changes', () => {
      const crop = arrivedCrop({}, true);

      crop.updateDetails({ notes: 'Strong stem' }, 'gardener', AT);

      expect(crop.arrival?.sownAtEstimated).toBe(true);
    });

    it.each([
      [
        'a sowing day after the arrival',
        { sownAt: day('2026-05-13') },
        'sownAt'
      ],
      ['a seed lot', { seedLotId: randomSeedLotId() }, 'seedLotId'],
      [
        'a planting day',
        { boughtSeedling: { plantedAt: day(ARRIVED) } },
        'boughtSeedling'
      ],
      [
        'only the estimated mark of a bought seedling',
        { boughtSeedling: { sownAtEstimated: true } },
        'boughtSeedling'
      ]
    ])('refuses %s and stays as it was', (_case, changes, field) => {
      const crop = arrivedCrop({}, true);
      const before = crop.toPrimitives();

      expect(
        domainErrorFields(() => crop.updateDetails(changes, 'gardener', AT))
      ).toEqual([field]);
      expect(crop.toPrimitives()).toEqual(before);
    });
  });
});

describe('PlantInstance given to another gardener', () => {
  const receiverId = randomUserId();
  const newBedId = randomBedId();

  const handover = (overrides: Partial<CropHandover> = {}): CropHandover => ({
    on: day(ARRIVED),
    receiverId,
    bedId: newBedId,
    ...overrides
  });

  it('gives a new crop that keeps where it comes from in time and nothing of the giver', () => {
    const crop = PlantInstanceMother.withTransplants(
      [randomBedId(), randomBedId()],
      ['2026-04-01'],
      {
        sownAt: PlantInstanceMother.sownOn(SOWN),
        germinatedAt: PlantInstanceMother.germinatedOn('2026-03-20'),
        seedLotId: randomSeedLotId(),
        holeId: createHoleId(random.uuid()),
        variety: 'Cherokee Purple',
        notes: 'By the kitchen door',
        position: new Coordinates(20, 30),
        growthStatus: CropGrowthStatus.SEEDED,
        version: 4
      }
    );
    const before = crop.toPrimitives();

    const arrived = crop.arriveIn(handover(), 'ana', AT);

    expect(arrived.toPrimitives()).toStrictEqual({
      id: arrived.id,
      userId: receiverId,
      bedId: newBedId,
      plantId: crop.plantId,
      position: { x: 20, y: 30 },
      growthStatus: CropGrowthStatus.SEEDED,
      instanceStatus: PlantInstanceLifecycleStatus.ACTIVE,
      sownAt: SOWN,
      arrival: { arrivedAt: ARRIVED },
      germinatedAt: '2026-03-20',
      variety: 'Cherokee Purple',
      metadata: {
        createdAt: AT,
        createdBy: 'ana',
        updatedAt: AT,
        updatedBy: 'ana'
      },
      version: 0
    });
    expect(arrived.id).not.toBe(crop.id);
    expect(crop.toPrimitives()).toEqual(before);
    expect(arrived.pullDomainEvents()).toEqual([]);
  });

  it.each([
    [
      'a bought seedling',
      PlantInstanceMother.boughtSeedling({
        sownAt: SOWN,
        plantedAt: '2026-04-01',
        sownAtEstimated: true
      })
    ],
    [
      'a crop that arrived before',
      PlantInstanceMother.arrived({
        sownAt: SOWN,
        arrivedAt: '2026-04-01',
        sownAtEstimated: true
      })
    ]
  ])('keeps the estimated mark of %s', (_case, crop) => {
    const arrived = crop.arriveIn(handover(), 'ana', AT).toPrimitives();

    expect(arrived.arrival).toStrictEqual({
      arrivedAt: ARRIVED,
      sownAtEstimated: true
    });
    expect(arrived).not.toHaveProperty('boughtSeedling');
  });

  it.each([
    ['its own variety', 'Raf', 'Marmande', 'Raf'],
    ['the variety of its lot', undefined, 'Marmande', 'Marmande'],
    ['no variety', undefined, undefined, undefined]
  ])('takes %s', (_case, variety, lotVariety, expected) => {
    const crop = PlantInstanceMother.create({ variety });

    expect(crop.arriveIn(handover({ lotVariety }), 'ana', AT).variety).toBe(
      expected
    );
  });

  it.each([
    ['container', CropGrowthStatus.SEEDED, CropGrowthStatus.PLANTED],
    ['seedbed', CropGrowthStatus.SEEDED, CropGrowthStatus.SEEDED],
    ['raised_bed', CropGrowthStatus.GROWING, CropGrowthStatus.GROWING]
  ] as const)(
    'lands in a %s as a transplant does when it is %s',
    (bedType, growthStatus, expected) => {
      const crop = PlantInstanceMother.withGrowthStatus(growthStatus);

      const arrived = crop.arriveIn(
        handover({
          replanting: { bedType, position: new Coordinates(5, 6) }
        }),
        'ana',
        AT
      );

      expect(arrived.growthStatus).toBe(expected);
      expect(arrived.position?.toPrimitives()).toEqual({ x: 5, y: 6 });
    }
  );

  it('has no position when a loose crop is given none', () => {
    const arrived = PlantInstanceMother.create().arriveIn(
      handover({ replanting: {} }),
      'ana',
      AT
    );

    expect(arrived.toPrimitives()).not.toHaveProperty('position');
  });

  it.each([CropGrowthStatus.HARVESTED, CropGrowthStatus.DEAD])(
    'gives no new crop when it is %s',
    (growthStatus) => {
      const crop = PlantInstanceMother.withGrowthStatus(growthStatus);

      expect(() => crop.arriveIn(handover(), 'ana', AT)).toThrow(
        DomainConflictException
      );
    }
  );

  describe('its closing', () => {
    it('ends on the day of the handover and keeps everything else', () => {
      const crop = PlantInstanceMother.sownFromLot({
        growthStatus: CropGrowthStatus.SEEDED
      });
      const before = crop.toPrimitives();

      crop.handOver(day(ARRIVED), 'ana', AT);

      expect(crop.toPrimitives()).toEqual({
        ...before,
        instanceStatus: PlantInstanceLifecycleStatus.REMOVED,
        removedAt: AT.toISOString(),
        endReason: CropEndReason.HANDED_OVER,
        endedAt: ARRIVED,
        metadata: { ...before.metadata, updatedAt: AT, updatedBy: 'ana' }
      });
      expect(PlantInstance.fromPrimitives(crop.toPrimitives()).endReason).toBe(
        CropEndReason.HANDED_OVER
      );
    });

    it('announces the removal of the crop', () => {
      const crop = PlantInstanceMother.create();

      crop.handOver(day(ARRIVED), 'ana', AT);

      expect(crop.pullDomainEvents()).toEqual([
        expect.objectContaining({
          eventName: 'plant-instance.removed',
          payload: {
            plantInstanceId: crop.id,
            ownerId: crop.userId,
            bedId: crop.bedId,
            reason: 'handed_over',
            removedAt: AT.toISOString(),
            removedBy: 'ana'
          }
        })
      ]);
    });

    it.each([
      ['removed', PlantInstanceMother.removed()],
      [
        'harvested',
        PlantInstanceMother.withGrowthStatus(CropGrowthStatus.HARVESTED)
      ],
      ['dead', PlantInstanceMother.withGrowthStatus(CropGrowthStatus.DEAD)]
    ])('is refused for a %s crop', (_case, crop) => {
      expect(() => crop.handOver(day(ARRIVED), 'ana', AT)).toThrow(
        DomainConflictException
      );
    });

    it.each([
      ['before it entered its bed', '2026-02-28'],
      ['that has not started anywhere', '2026-05-17']
    ])('is refused on a day %s', (_case, on) => {
      expect(() =>
        PlantInstanceMother.create().handOver(day(on), 'ana', AT)
      ).toThrow(InvalidArgumentException);
    });
  });

  it('names the field of the caller when the day is before the entry in the bed', () => {
    const crop = arrivedCrop();

    expect(() =>
      crop.assertInCurrentBedOn(day(ARRIVED), 'handedOverAt')
    ).not.toThrow();
    expect(
      domainErrorFields(() =>
        crop.assertInCurrentBedOn(day('2026-05-11'), 'handedOverAt')
      )
    ).toEqual(['handedOverAt']);
  });
});
