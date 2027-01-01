import { BoughtSeedling } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/value-objects/index.js';
import { InvalidArgumentException } from '../../../../../../src/Contexts/shared/domain/errors/index.js';
import { domainErrorFields } from '../../../../../shared/domain/errors/domainErrorFields.js';

describe('BoughtSeedling', () => {
  it('reads a planting day with a recorded sowing day', () => {
    const seedling = BoughtSeedling.fromPrimitives({ plantedAt: '2026-05-10' });

    expect(seedling.plantedAt.toString()).toBe('2026-05-10');
    expect(seedling.sownAtEstimated).toBe(false);
  });

  it('reads a planting day with an estimated sowing day', () => {
    const seedling = BoughtSeedling.fromPrimitives({
      plantedAt: '2026-05-10',
      sownAtEstimated: true
    });

    expect(seedling.sownAtEstimated).toBe(true);
  });

  it.each(['2026-13-01', '10/05/2026'])(
    'refuses the malformed planting day %s on the planting day field',
    (plantedAt) => {
      expect(() => BoughtSeedling.fromPrimitives({ plantedAt })).toThrow(
        InvalidArgumentException
      );
      expect(
        domainErrorFields(() => BoughtSeedling.fromPrimitives({ plantedAt }))
      ).toEqual(['boughtSeedling.plantedAt']);
    }
  );

  it('accepts a planting day in the future', () => {
    expect(() =>
      BoughtSeedling.fromPrimitives({ plantedAt: '2099-01-01' })
    ).not.toThrow();
  });

  it('serialises the estimated flag only when the sowing day is a guess', () => {
    expect(
      BoughtSeedling.fromPrimitives({
        plantedAt: '2026-05-10',
        sownAtEstimated: true
      }).toPrimitives()
    ).toEqual({ plantedAt: '2026-05-10', sownAtEstimated: true });

    const recorded = BoughtSeedling.fromPrimitives({
      plantedAt: '2026-05-10'
    }).toPrimitives();

    expect(recorded).toEqual({ plantedAt: '2026-05-10' });
    expect(recorded).not.toHaveProperty('sownAtEstimated');
  });

  it('keeps the nursery name without the spaces around it', () => {
    expect(
      BoughtSeedling.fromPrimitives({
        plantedAt: '2026-05-10',
        nursery: '  Vivero del barrio '
      }).toPrimitives()
    ).toEqual({ plantedAt: '2026-05-10', nursery: 'Vivero del barrio' });
  });

  it('accepts a nursery name of 100 characters', () => {
    const nursery = 'v'.repeat(100);

    expect(
      BoughtSeedling.fromPrimitives({ plantedAt: '2026-05-10', nursery })
        .nursery
    ).toBe(nursery);
  });

  it.each(['v'.repeat(101), '', '   '])(
    'refuses the nursery name "%s" on the nursery field',
    (nursery) => {
      expect(
        domainErrorFields(() =>
          BoughtSeedling.fromPrimitives({ plantedAt: '2026-05-10', nursery })
        )
      ).toEqual(['boughtSeedling.nursery']);
    }
  );

  it('serialises no nursery when it has no name', () => {
    expect(
      BoughtSeedling.fromPrimitives({ plantedAt: '2026-05-10' }).toPrimitives()
    ).not.toHaveProperty('nursery');
  });
});
