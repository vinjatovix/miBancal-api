import { randomBedId } from '../../../../../../src/Contexts/Agro/Beds/domain/BedId.js';
import {
  CropEndReason,
  type CropEnding,
  CropGrowthStatus,
  PlantInstanceLifecycleStatus
} from '../../../../../../src/Contexts/Agro/PlantInstances/domain/entities/types/index.js';
import { PlantInstanceRemoved } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/events/index.js';
import {
  DomainConflictException,
  InvalidArgumentException
} from '../../../../../../src/Contexts/shared/domain/errors/index.js';
import { CalendarDate } from '../../../../../../src/shared/domain/value-objects/index.js';
import { invalidArgumentErrorsOf } from '../../../../shared/fixtures/invalidArgumentErrorsOf.js';
import { PlantInstanceMother } from '../mothers/PlantInstanceMother.js';

const AT = new Date('2026-12-06T12:00:00.000Z');
const day = (value: string): CalendarDate => CalendarDate.parse(value, 'day');

const harvestedOn = (value: string): CropEnding => ({
  reason: CropEndReason.HARVESTED,
  on: day(value)
});

const sownOn = (value: string) =>
  PlantInstanceMother.create({ sownAt: PlantInstanceMother.sownOn(value) });

describe('PlantInstance removal with a reason', () => {
  it('ends a harvested crop on the given day with its final growth status', () => {
    const crop = sownOn('2026-03-10');

    crop.markAsRemoved(harvestedOn('2026-09-15'), 'gardener', AT);

    expect(crop.instanceStatus).toBe(PlantInstanceLifecycleStatus.REMOVED);
    expect(crop.removedAt).toEqual(AT);
    expect(crop.endReason).toBe(CropEndReason.HARVESTED);
    expect(crop.endedAt?.toString()).toBe('2026-09-15');
    expect(crop.growthStatus).toBe(CropGrowthStatus.HARVESTED);
    expect(crop.metadata.updatedBy).toBe('gardener');
  });

  it('ends a dead crop on the UTC day of the removal when no day is given', () => {
    const crop = sownOn('2026-03-10');

    crop.markAsRemoved({ reason: CropEndReason.DEAD }, 'gardener', AT);

    expect(crop.endReason).toBe(CropEndReason.DEAD);
    expect(crop.endedAt?.toString()).toBe('2026-12-06');
    expect(crop.growthStatus).toBe(CropGrowthStatus.DEAD);
  });

  it('records a mistake without an end day and keeps the growth status', () => {
    const crop = PlantInstanceMother.withGrowthStatus(CropGrowthStatus.GROWING);

    crop.markAsRemoved({ reason: CropEndReason.MISTAKE }, 'gardener', AT);

    expect(crop.instanceStatus).toBe(PlantInstanceLifecycleStatus.REMOVED);
    expect(crop.endReason).toBe(CropEndReason.MISTAKE);
    expect(crop.endedAt).toBeUndefined();
    expect(crop.growthStatus).toBe(CropGrowthStatus.GROWING);
  });

  it('lets a crop already marked harvested end as dead', () => {
    const crop = PlantInstanceMother.withGrowthStatus(
      CropGrowthStatus.HARVESTED
    );

    crop.markAsRemoved({ reason: CropEndReason.DEAD }, 'gardener', AT);

    expect(crop.growthStatus).toBe(CropGrowthStatus.DEAD);
  });

  it('refuses to remove a removed crop again and keeps its reason and day', () => {
    const crop = PlantInstanceMother.removedWith(
      CropEndReason.HARVESTED,
      '2026-09-15'
    );

    expect(() =>
      crop.markAsRemoved({ reason: CropEndReason.DEAD }, 'gardener', AT)
    ).toThrow(DomainConflictException);
    expect(crop.endReason).toBe(CropEndReason.HARVESTED);
    expect(crop.endedAt?.toString()).toBe('2026-09-15');
  });

  describe('the removal announcement', () => {
    it.each([
      [CropEndReason.HARVESTED, harvestedOn('2026-09-15')],
      [CropEndReason.DEAD, { reason: CropEndReason.DEAD } as const],
      [CropEndReason.MISTAKE, { reason: CropEndReason.MISTAKE } as const]
    ])(
      'records exactly one removal of the crop ended as %s',
      (reason, ending) => {
        const crop = sownOn('2026-03-10');

        crop.markAsRemoved(ending, 'remover', AT);

        const events = crop.pullDomainEvents();
        expect(events).toHaveLength(1);
        expect(events[0]).toBeInstanceOf(PlantInstanceRemoved);
        expect(events[0]?.aggregateId).toBe(crop.id);
        expect(events[0]?.occurredAt).toEqual(AT);
        expect(events[0]?.payload).toEqual({
          plantInstanceId: crop.id,
          ownerId: crop.userId,
          bedId: crop.bedId,
          reason,
          removedAt: AT.toISOString(),
          removedBy: 'remover'
        });
      }
    );

    it('names the bed a moved crop was in when it was removed, not the one it left', () => {
      const leftBed = randomBedId();
      const currentBed = randomBedId();
      const crop = PlantInstanceMother.withTransplants(
        [leftBed, currentBed],
        ['2026-04-15']
      );

      crop.markAsRemoved({ reason: CropEndReason.DEAD }, 'gardener', AT);

      expect(crop.pullDomainEvents()[0]?.payload).toMatchObject({
        bedId: currentBed
      });
    });

    it('records nothing when the crop is already removed', () => {
      const crop = PlantInstanceMother.removedWith(
        CropEndReason.HARVESTED,
        '2026-09-15'
      );

      expect(() =>
        crop.markAsRemoved({ reason: CropEndReason.DEAD }, 'gardener', AT)
      ).toThrow(DomainConflictException);
      expect(crop.pullDomainEvents()).toEqual([]);
    });

    it('records nothing when the end day is out of range', () => {
      const crop = sownOn('2026-03-10');

      expect(() =>
        crop.markAsRemoved(harvestedOn('2026-03-09'), 'gardener', AT)
      ).toThrow(InvalidArgumentException);
      expect(crop.pullDomainEvents()).toEqual([]);
    });

    it.each([CropGrowthStatus.HARVESTED, CropGrowthStatus.DEAD])(
      'records nothing when the growth status changes to %s without a removal',
      (growthStatus) => {
        const crop = PlantInstanceMother.withGrowthStatus(
          CropGrowthStatus.GROWING
        );

        crop.updateDetails({ growthStatus }, 'gardener', AT);

        expect(crop.instanceStatus).toBe(PlantInstanceLifecycleStatus.ACTIVE);
        expect(crop.pullDomainEvents()).toEqual([]);
      }
    );
  });

  describe('the end day', () => {
    it.each([
      ['the sowing day', sownOn('2026-03-10'), '2026-03-09'],
      [
        'the planting day of a bought seedling',
        PlantInstanceMother.boughtSeedling({
          sownAt: '2026-03-01',
          plantedAt: '2026-04-10'
        }),
        '2026-04-09'
      ],
      [
        'the latest transplant day',
        PlantInstanceMother.withTransplants(
          [randomBedId(), randomBedId()],
          ['2026-05-20']
        ),
        '2026-05-19'
      ]
    ])('must not be earlier than %s', (_bound, crop, endDay) => {
      const errors = invalidArgumentErrorsOf(() =>
        crop.markAsRemoved(harvestedOn(endDay), 'gardener', AT)
      );

      expect(Object.keys(errors)).toEqual(['endedAt']);
      expect(crop.instanceStatus).toBe(PlantInstanceLifecycleStatus.ACTIVE);
    });

    it.each([
      ['a crop sown in place', sownOn('2026-03-10'), '2026-03-10'],
      [
        'a bought seedling',
        PlantInstanceMother.boughtSeedling({
          sownAt: '2026-03-01',
          plantedAt: '2026-04-02'
        }),
        '2026-04-02'
      ],
      [
        'a crop transplanted twice',
        PlantInstanceMother.transplantedOn(['2026-04-15', '2026-05-20'], {
          sownAt: PlantInstanceMother.sownOn('2026-03-10')
        }),
        '2026-05-20'
      ]
    ])('may be the day %s entered its bed', (_case, crop, entryDay) => {
      crop.markAsRemoved(harvestedOn(entryDay), 'gardener', AT);

      expect(crop.endedAt?.toString()).toBe(entryDay);
    });

    it('may be a day already started somewhere on Earth', () => {
      const crop = sownOn('2026-03-10');

      crop.markAsRemoved(harvestedOn('2026-12-07'), 'gardener', AT);

      expect(crop.endedAt?.toString()).toBe('2026-12-07');
    });

    it('must not be a day not yet started anywhere on Earth', () => {
      const crop = sownOn('2026-03-10');

      const errors = invalidArgumentErrorsOf(() =>
        crop.markAsRemoved(harvestedOn('2026-12-08'), 'gardener', AT)
      );

      expect(Object.keys(errors)).toEqual(['endedAt']);
    });

    it('refuses the default day for a crop whose sowing is still planned', () => {
      const crop = sownOn('2026-12-20');

      expect(() =>
        crop.markAsRemoved({ reason: CropEndReason.HARVESTED }, 'gardener', AT)
      ).toThrow(InvalidArgumentException);
    });

    it('is not needed to remove a crop whose sowing is still planned by mistake', () => {
      const crop = sownOn('2026-12-20');

      crop.markAsRemoved({ reason: CropEndReason.MISTAKE }, 'gardener', AT);

      expect(crop.endReason).toBe(CropEndReason.MISTAKE);
    });
  });

  describe('the presence-only ends of a sown seed', () => {
    it('records not_germinated without an end day and keeps the growth status', () => {
      const crop = PlantInstanceMother.withGrowthStatus(
        CropGrowthStatus.SEEDED
      );

      crop.markAsRemoved(
        { reason: CropEndReason.NOT_GERMINATED },
        'gardener',
        AT
      );

      expect(crop.endReason).toBe(CropEndReason.NOT_GERMINATED);
      expect(crop.endedAt).toBeUndefined();
      expect(crop.growthStatus).toBe(CropGrowthStatus.SEEDED);
    });

    it('ends a thinned crop with an explicit end day and keeps its growth status', () => {
      const crop = sownOn('2026-03-10');

      crop.markAsRemoved(
        { reason: CropEndReason.THINNED, on: day('2026-04-15') },
        'gardener',
        AT
      );

      expect(crop.instanceStatus).toBe(PlantInstanceLifecycleStatus.REMOVED);
      expect(crop.endReason).toBe(CropEndReason.THINNED);
      expect(crop.endedAt?.toString()).toBe('2026-04-15');
      expect(crop.growthStatus).toBe(CropGrowthStatus.PLANTED);
    });

    it('ends a thinned crop on the UTC day when no day is given', () => {
      const crop = sownOn('2026-03-10');

      crop.markAsRemoved({ reason: CropEndReason.THINNED }, 'gardener', AT);

      expect(crop.endReason).toBe(CropEndReason.THINNED);
      expect(crop.endedAt?.toString()).toBe('2026-12-06');
      expect(crop.growthStatus).toBe(CropGrowthStatus.PLANTED);
    });

    it('defaults to the bed entry day when that day is later than UTC and has started on Earth', () => {
      const atUtc = new Date('2026-06-09T22:00:00.000Z');
      const crop = sownOn('2026-06-10');

      crop.markAsRemoved({ reason: CropEndReason.THINNED }, 'gardener', atUtc);

      expect(crop.endedAt?.toString()).toBe('2026-06-10');
    });

    it('refuses to thin without a day when the crop entry day has not started on Earth', () => {
      const crop = sownOn('2026-12-20');

      const errors = invalidArgumentErrorsOf(() =>
        crop.markAsRemoved({ reason: CropEndReason.THINNED }, 'gardener', AT)
      );

      expect(Object.keys(errors)).toEqual(['endedAt']);
    });

    it('refuses an explicit thinning end day earlier than bed entry', () => {
      const crop = sownOn('2026-03-10');

      const errors = invalidArgumentErrorsOf(() =>
        crop.markAsRemoved(
          { reason: CropEndReason.THINNED, on: day('2026-03-09') },
          'gardener',
          AT
        )
      );

      expect(Object.keys(errors)).toEqual(['endedAt']);
    });

    it('refuses an explicit thinning end day not yet started on Earth', () => {
      const crop = sownOn('2026-03-10');

      const errors = invalidArgumentErrorsOf(() =>
        crop.markAsRemoved(
          { reason: CropEndReason.THINNED, on: day('2026-12-08') },
          'gardener',
          AT
        )
      );

      expect(Object.keys(errors)).toEqual(['endedAt']);
    });

    it('keeps the germination day of a thinned seedling', () => {
      const crop = PlantInstanceMother.create({
        germinatedAt: PlantInstanceMother.germinatedOn('2026-03-09')
      });

      crop.markAsRemoved({ reason: CropEndReason.THINNED }, 'gardener', AT);

      expect(crop.germinatedAt?.toString()).toBe('2026-03-09');
    });

    it('refuses not germinated on a seed that sprouted', () => {
      const crop = PlantInstanceMother.create({
        germinatedAt: PlantInstanceMother.germinatedOn('2026-03-09')
      });

      const errors = invalidArgumentErrorsOf(() =>
        crop.markAsRemoved(
          { reason: CropEndReason.NOT_GERMINATED },
          'gardener',
          AT
        )
      );

      expect(Object.keys(errors)).toEqual(['reason']);
    });

    it('refuses not germinated on a transplanted seedling', () => {
      const crop = PlantInstanceMother.transplantedOn(['2026-04-01']);

      const errors = invalidArgumentErrorsOf(() =>
        crop.markAsRemoved(
          { reason: CropEndReason.NOT_GERMINATED },
          'gardener',
          AT
        )
      );

      expect(Object.keys(errors)).toEqual(['reason']);
    });

    it('reports an already removed crop before checking the germination', () => {
      const crop = PlantInstanceMother.removedWith(
        CropEndReason.THINNED,
        undefined,
        {
          germinatedAt: PlantInstanceMother.germinatedOn('2026-03-09')
        }
      );

      expect(() =>
        crop.markAsRemoved(
          { reason: CropEndReason.NOT_GERMINATED },
          'gardener',
          AT
        )
      ).toThrow(DomainConflictException);
    });
  });
});
