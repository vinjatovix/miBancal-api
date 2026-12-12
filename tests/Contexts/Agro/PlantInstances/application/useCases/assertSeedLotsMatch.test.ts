import { assertSeedLotsMatch } from '../../../../../../src/Contexts/Agro/PlantInstances/application/useCases/assertSeedLotsMatch.js';
import { randomPlantId } from '../../../../../../src/Contexts/Agro/Plants/domain/PlantId.js';
import { randomSeedLotId } from '../../../../../../src/Contexts/Agro/SeedLots/domain/SeedLotId.js';
import { invalidArgumentErrorsOf } from '../../../../shared/fixtures/invalidArgumentErrorsOf.js';

describe('assertSeedLotsMatch', () => {
  const plantId = randomPlantId();
  const seedLotId = randomSeedLotId();
  const liveLot = { id: seedLotId, plantId };

  it('accepts a claim on a live lot of the same plant', () => {
    expect(() =>
      assertSeedLotsMatch(
        [{ seedLotId, plantId, field: 'seedLotId' }],
        [liveLot]
      )
    ).not.toThrow();
  });

  it('accepts a request where no crop names a lot', () => {
    expect(() => assertSeedLotsMatch([], [])).not.toThrow();
  });

  it('refuses a lot that was not found live for the user on its field', () => {
    const errors = invalidArgumentErrorsOf(() =>
      assertSeedLotsMatch([{ seedLotId, plantId, field: 'seedLotId' }], [])
    );

    expect(Object.keys(errors)).toEqual(['seedLotId']);
  });

  it('refuses every batch item whose lot is of another plant', () => {
    const errors = invalidArgumentErrorsOf(() =>
      assertSeedLotsMatch(
        [
          { seedLotId, plantId, field: 'items.0.seedLotId' },
          {
            seedLotId,
            plantId: randomPlantId(),
            field: 'items.1.seedLotId'
          },
          {
            seedLotId: randomSeedLotId(),
            plantId,
            field: 'items.2.seedLotId'
          }
        ],
        [liveLot]
      )
    );

    expect(Object.keys(errors)).toEqual([
      'items.1.seedLotId',
      'items.2.seedLotId'
    ]);
  });
});
