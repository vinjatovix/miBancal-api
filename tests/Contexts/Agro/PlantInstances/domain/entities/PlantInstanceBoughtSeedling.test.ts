import { PlantInstance } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/entities/PlantInstance.js';
import { CropGrowthStatus } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/entities/types/index.js';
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
  });
});
