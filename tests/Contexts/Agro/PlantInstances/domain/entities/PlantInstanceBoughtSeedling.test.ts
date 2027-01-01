import { randomBedId } from '../../../../../../src/Contexts/Agro/Beds/domain/BedId.js';
import { PlantInstance } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/entities/PlantInstance.js';
import {
  CropEndReason,
  CropGrowthStatus
} from '../../../../../../src/Contexts/Agro/PlantInstances/domain/entities/types/index.js';
import { InvalidArgumentException } from '../../../../../../src/Contexts/shared/domain/errors/index.js';
import { Metadata } from '../../../../../../src/Contexts/shared/domain/valueObject/Metadata.js';
import { CalendarDate } from '../../../../../../src/shared/domain/value-objects/index.js';
import { domainErrorFields } from '../../../../../shared/domain/errors/domainErrorFields.js';
import { PlantInstanceMother } from '../mothers/PlantInstanceMother.js';

describe('PlantInstance bought seedling', () => {
  describe('state', () => {
    it('holds the planting day and the estimated flag', () => {
      const crop = PlantInstanceMother.boughtSeedling({
        plantedAt: '2026-05-10',
        sownAt: '2026-03-25',
        sownAtEstimated: true
      });

      expect(crop.sownAt.toString()).toBe('2026-03-25');
      expect(crop.boughtSeedling?.plantedAt.toString()).toBe('2026-05-10');
      expect(crop.boughtSeedling?.sownAtEstimated).toBe(true);
    });

    it('round-trips the record through primitives', () => {
      const primitives = PlantInstanceMother.boughtSeedling({
        plantedAt: '2026-05-10',
        sownAt: '2026-03-25',
        sownAtEstimated: true
      }).toPrimitives();

      expect(primitives.boughtSeedling).toEqual({
        plantedAt: '2026-05-10',
        sownAtEstimated: true
      });
      expect(PlantInstance.fromPrimitives(primitives).toPrimitives()).toEqual(
        primitives
      );
    });

    it('serialises a recorded sowing day without the estimated flag', () => {
      const primitives = PlantInstanceMother.boughtSeedling({
        plantedAt: '2026-05-10',
        sownAt: '2026-03-25'
      }).toPrimitives();

      expect(primitives.boughtSeedling).toEqual({ plantedAt: '2026-05-10' });
    });

    it('serialises a crop sown in place without a bought-seedling key', () => {
      const primitives = PlantInstanceMother.create().toPrimitives();

      expect(primitives).not.toHaveProperty('boughtSeedling');
      expect(
        PlantInstance.fromPrimitives(primitives).boughtSeedling
      ).toBeUndefined();
    });

    it('accepts a sowing day equal to the planting day', () => {
      expect(() =>
        PlantInstanceMother.boughtSeedling({
          plantedAt: '2026-05-10',
          sownAt: '2026-05-10'
        })
      ).not.toThrow();
    });

    it('refuses a sowing day later than the planting day', () => {
      expect(() =>
        PlantInstanceMother.boughtSeedling({
          plantedAt: '2026-05-10',
          sownAt: '2026-05-11'
        })
      ).toThrow(InvalidArgumentException);
      expect(
        domainErrorFields(() =>
          PlantInstanceMother.boughtSeedling({
            plantedAt: '2026-05-10',
            sownAt: '2026-05-11'
          })
        )
      ).toEqual(['sownAt']);
    });

    it('refuses a planting day later than the first transplant', () => {
      expect(
        domainErrorFields(() =>
          PlantInstanceMother.transplantedOn(['2026-05-01'], {
            sownAt: PlantInstanceMother.sownOn('2026-03-25'),
            boughtSeedling: PlantInstanceMother.seedlingRecord('2026-05-10')
          })
        )
      ).toEqual(['boughtSeedling.plantedAt']);
    });

    it('accepts a planting day on the first transplant', () => {
      expect(() =>
        PlantInstanceMother.transplantedOn(['2026-05-10'], {
          sownAt: PlantInstanceMother.sownOn('2026-03-25'),
          boughtSeedling: PlantInstanceMother.seedlingRecord('2026-05-10')
        })
      ).not.toThrow();
    });

    it('refuses a stored crop whose sowing day is after its planting day', () => {
      const primitives = PlantInstanceMother.create().toPrimitives();

      expect(
        domainErrorFields(() =>
          PlantInstance.fromPrimitives({
            ...primitives,
            sownAt: '2026-05-11',
            boughtSeedling: { plantedAt: '2026-05-10' }
          })
        )
      ).toEqual(['sownAt']);
    });

    it('refuses a stored crop planted after its first transplant', () => {
      const primitives = PlantInstanceMother.transplantedOn(['2026-05-01'], {
        sownAt: PlantInstanceMother.sownOn('2026-03-25')
      }).toPrimitives();

      expect(
        domainErrorFields(() =>
          PlantInstance.fromPrimitives({
            ...primitives,
            boughtSeedling: { plantedAt: '2026-05-10' }
          })
        )
      ).toEqual(['boughtSeedling.plantedAt']);
    });

    it('refuses a stored crop with a malformed planting day', () => {
      const primitives = PlantInstanceMother.create().toPrimitives();

      expect(
        domainErrorFields(() =>
          PlantInstance.fromPrimitives({
            ...primitives,
            boughtSeedling: { plantedAt: '2026-13-01' }
          })
        )
      ).toEqual(['boughtSeedling.plantedAt']);
    });

    it('still refuses a crop sown after its first transplant on the sowing day', () => {
      expect(
        domainErrorFields(() =>
          PlantInstanceMother.transplantedOn(['2026-03-01'], {
            sownAt: PlantInstanceMother.sownOn('2026-03-02')
          })
        )
      ).toEqual(['sownAt']);
    });
  });

  describe('correcting the record', () => {
    const AT = new Date('2026-06-15T15:00:00.000Z');
    const planted = (value: string): CalendarDate =>
      CalendarDate.parse(value, 'boughtSeedling.plantedAt');
    const initialMetadata = (): Metadata =>
      Metadata.fromPrimitives({
        createdAt: new Date('2026-03-01T00:00:00.000Z'),
        createdBy: 'gardener',
        updatedAt: new Date('2026-03-01T00:00:00.000Z'),
        updatedBy: 'gardener'
      });
    const ordinary = (): PlantInstance =>
      PlantInstanceMother.create({
        sownAt: PlantInstanceMother.sownOn('2026-05-10'),
        metadata: initialMetadata()
      });
    const seedling = (sownAtEstimated = false): PlantInstance =>
      PlantInstanceMother.boughtSeedling(
        { plantedAt: '2026-05-10', sownAt: '2026-03-25', sownAtEstimated },
        { metadata: initialMetadata() }
      );

    it('converts a crop sown in place into a bought seedling', () => {
      const crop = ordinary();

      crop.updateDetails(
        {
          sownAt: PlantInstanceMother.sownOn('2026-03-25'),
          boughtSeedling: { plantedAt: planted('2026-05-10') }
        },
        'editor',
        AT
      );

      expect(crop.sownAt.toString()).toBe('2026-03-25');
      expect(crop.toPrimitives().boughtSeedling).toEqual({
        plantedAt: '2026-05-10'
      });
      expect(crop.metadata.updatedAt).toEqual(AT);
      expect(crop.metadata.updatedBy).toBe('editor');
    });

    it('refuses a conversion without a planting day and keeps the crop', () => {
      const crop = ordinary();
      const before = crop.toPrimitives();

      expect(
        domainErrorFields(() =>
          crop.updateDetails(
            {
              sownAt: PlantInstanceMother.sownOn('2026-03-25'),
              boughtSeedling: { sownAtEstimated: true }
            },
            'editor',
            AT
          )
        )
      ).toEqual(['boughtSeedling.plantedAt']);
      expect(crop.toPrimitives()).toEqual(before);
    });

    it('corrects only the planting day and keeps the sowing day and flag', () => {
      const crop = seedling(true);

      crop.updateDetails(
        { boughtSeedling: { plantedAt: planted('2026-05-12') } },
        'editor',
        AT
      );

      expect(crop.sownAt.toString()).toBe('2026-03-25');
      expect(crop.toPrimitives().boughtSeedling).toEqual({
        plantedAt: '2026-05-12',
        sownAtEstimated: true
      });
    });

    it('refuses a planting day before the sowing day on the sowing day', () => {
      const crop = seedling();

      expect(
        domainErrorFields(() =>
          crop.updateDetails(
            { boughtSeedling: { plantedAt: planted('2026-03-24') } },
            'editor',
            AT
          )
        )
      ).toEqual(['sownAt']);
    });

    it('refuses a planting day after the first transplant', () => {
      const crop = PlantInstanceMother.transplantedOn(['2026-05-20'], {
        sownAt: PlantInstanceMother.sownOn('2026-03-25'),
        boughtSeedling: PlantInstanceMother.seedlingRecord('2026-05-10')
      });

      expect(
        domainErrorFields(() =>
          crop.updateDetails(
            { boughtSeedling: { plantedAt: planted('2026-05-21') } },
            'editor',
            AT
          )
        )
      ).toEqual(['boughtSeedling.plantedAt']);
    });

    it('accepts a planting day on the first transplant', () => {
      const crop = PlantInstanceMother.transplantedOn(['2026-05-20'], {
        sownAt: PlantInstanceMother.sownOn('2026-03-25'),
        boughtSeedling: PlantInstanceMother.seedlingRecord('2026-05-10')
      });

      crop.updateDetails(
        { boughtSeedling: { plantedAt: planted('2026-05-20') } },
        'editor',
        AT
      );

      expect(crop.boughtSeedling?.plantedAt.toString()).toBe('2026-05-20');
    });

    it('clears the record and keeps the sowing day', () => {
      const crop = seedling();

      crop.updateDetails({ boughtSeedling: null }, 'editor', AT);

      expect(crop.boughtSeedling).toBeUndefined();
      expect(crop.sownAt.toString()).toBe('2026-03-25');
      expect(crop.toPrimitives()).not.toHaveProperty('boughtSeedling');
      expect(crop.metadata.updatedAt).toEqual(AT);
    });

    it('clears the record with a new sowing day as an ordinary correction', () => {
      const crop = PlantInstanceMother.transplantedOn(['2026-05-20'], {
        sownAt: PlantInstanceMother.sownOn('2026-03-25'),
        boughtSeedling: PlantInstanceMother.seedlingRecord('2026-05-10')
      });

      crop.updateDetails(
        {
          boughtSeedling: null,
          sownAt: PlantInstanceMother.sownOn('2026-05-10')
        },
        'editor',
        AT
      );

      expect(crop.boughtSeedling).toBeUndefined();
      expect(crop.sownAt.toString()).toBe('2026-05-10');
      expect(
        domainErrorFields(() =>
          crop.updateDetails(
            { sownAt: PlantInstanceMother.sownOn('2026-05-21') },
            'editor',
            AT
          )
        )
      ).toEqual(['sownAt']);
    });

    it('changes nothing for an empty change', () => {
      const crop = seedling(true);
      const before = crop.toPrimitives();

      crop.updateDetails({ boughtSeedling: {} }, 'editor', AT);

      expect(crop.toPrimitives()).toEqual(before);
    });

    it('changes nothing when the same values are sent', () => {
      const crop = seedling(true);
      const before = crop.toPrimitives();

      crop.updateDetails(
        {
          boughtSeedling: {
            plantedAt: planted('2026-05-10'),
            sownAtEstimated: true
          }
        },
        'editor',
        AT
      );

      expect(crop.toPrimitives()).toEqual(before);
    });

    it('keeps the growth status when a seeded crop becomes a bought seedling', () => {
      const crop = PlantInstanceMother.create({
        sownAt: PlantInstanceMother.sownOn('2026-05-10'),
        growthStatus: CropGrowthStatus.SEEDED
      });

      crop.updateDetails(
        { boughtSeedling: { plantedAt: planted('2026-05-10') } },
        'editor',
        AT
      );

      expect(crop.growthStatus).toBe(CropGrowthStatus.SEEDED);
    });

    describe('nursery name', () => {
      const named = (): PlantInstance =>
        PlantInstanceMother.boughtSeedling(
          {
            plantedAt: '2026-05-10',
            sownAt: '2026-03-25',
            nursery: 'Vivero del barrio'
          },
          { metadata: initialMetadata() }
        );

      it('records who changed only the nursery and when', () => {
        const crop = named();

        crop.updateDetails(
          { boughtSeedling: { nursery: 'Semillas Ana' } },
          'editor',
          AT
        );

        expect(crop.toPrimitives().boughtSeedling).toEqual({
          plantedAt: '2026-05-10',
          nursery: 'Semillas Ana'
        });
        expect(crop.metadata.updatedAt).toEqual(AT);
        expect(crop.metadata.updatedBy).toBe('editor');
      });

      it('changes nothing when the same nursery is sent', () => {
        const crop = named();
        const before = crop.toPrimitives();

        crop.updateDetails(
          { boughtSeedling: { nursery: 'Vivero del barrio' } },
          'editor',
          AT
        );

        expect(crop.toPrimitives()).toEqual(before);
      });
    });
  });

  describe('start in the garden', () => {
    const DATES = { plantedAt: '2026-05-10', sownAt: '2026-03-25' };

    it('is the planting in its bed, with the nursery', () => {
      const crop = PlantInstanceMother.boughtSeedling({
        ...DATES,
        nursery: 'Vivero del barrio'
      });

      expect(crop.start).toStrictEqual({
        type: 'seedlingPlanting',
        bedId: crop.bedId,
        day: crop.boughtSeedling?.plantedAt,
        nursery: 'Vivero del barrio'
      });
    });

    it('stays in the first bed after a transplant and names no unknown nursery', () => {
      const tray = randomBedId();
      const crop = PlantInstanceMother.withTransplants(
        [tray, randomBedId(), randomBedId()],
        ['2026-05-20', '2026-06-01'],
        { boughtSeedling: PlantInstanceMother.seedlingRecord(DATES.plantedAt) }
      );

      expect(crop.start).toStrictEqual({
        type: 'seedlingPlanting',
        bedId: tray,
        day: crop.boughtSeedling?.plantedAt
      });
    });

    it('ends when the crop is removed as a mistake, which keeps its record', () => {
      const crop = PlantInstanceMother.boughtSeedling(DATES);

      crop.markAsRemoved({ reason: CropEndReason.MISTAKE }, 'editor');

      expect(crop.start).toBeUndefined();
      expect(crop.boughtSeedling).toBeDefined();
    });

    it('stays when the crop is harvested', () => {
      const crop = PlantInstanceMother.boughtSeedling(DATES);
      const before = crop.start;

      crop.markAsRemoved(
        {
          reason: CropEndReason.HARVESTED,
          on: CalendarDate.parse('2026-08-01', 'endedAt')
        },
        'editor',
        new Date('2026-08-02T12:00:00.000Z')
      );

      expect(before).toBeDefined();
      expect(crop.start).toEqual(before);
    });

    it('is unknown for a crop neither bought nor confirmed as sown', () => {
      expect(PlantInstanceMother.create().start).toBeUndefined();
    });
  });
});
