import { describe, expect, it } from '@jest/globals';

import { InvalidArgumentException } from '../../../../../src/Contexts/shared/domain/errors/index.js';
import {
  Coordinates,
  GeographicCell
} from '../../../../../src/Contexts/shared/domain/spatial/index.js';
import { GetCellClimatology } from '../../../../../src/Contexts/Weather/Climatology/application/useCases/GetCellClimatology.js';
import { InMemoryCellClimatologyRepository } from '../__mocks__/InMemoryCellClimatologyRepository.js';
import { CellClimatologyMother } from '../domain/CellClimatologyMother.js';

const PRECISION = 6;
const MADRID = { latitude: 40.4168, longitude: -3.7038 };
const MADRID_CELL = GeographicCell.fromCoordinates(
  Coordinates.fromPrimitives(MADRID),
  PRECISION
).value;

const buildUseCase = (repository: InMemoryCellClimatologyRepository) =>
  new GetCellClimatology({
    cellClimatologyRepository: repository,
    weatherGeohashPrecision: PRECISION
  });

describe('GetCellClimatology', () => {
  it('returns the stored table of a cell as stored', async () => {
    const table = CellClimatologyMother.computed({ cell: 'ezjmgt' });
    const repository = new InMemoryCellClimatologyRepository([table]);

    const found = await buildUseCase(repository).execute({ cell: 'ezjmgt' });

    expect(found?.toPrimitives()).toEqual(table.toPrimitives());
  });

  it('resolves coordinates to the same cell as the forecast and the history', async () => {
    const table = CellClimatologyMother.computed({ cell: MADRID_CELL });
    const repository = new InMemoryCellClimatologyRepository([table]);

    const found = await buildUseCase(repository).execute(MADRID);

    expect(found?.cell).toBe(MADRID_CELL);
    expect(found?.toPrimitives()).toEqual(table.toPrimitives());
  });

  it.each([
    ['an unknown cell', { cell: 'unknown' }],
    ['coordinates of a cell without a table', { latitude: 10, longitude: 10 }]
  ])('gives no table for %s', async (_case, input) => {
    const repository = new InMemoryCellClimatologyRepository([
      CellClimatologyMother.computed({ cell: MADRID_CELL })
    ]);

    await expect(
      buildUseCase(repository).execute(input)
    ).resolves.toBeUndefined();
  });

  it('rejects coordinates out of range', async () => {
    const repository = new InMemoryCellClimatologyRepository();

    await expect(
      buildUseCase(repository).execute({ latitude: 91, longitude: 0 })
    ).rejects.toBeInstanceOf(InvalidArgumentException);
  });

  it('never writes anything', async () => {
    const repository = new InMemoryCellClimatologyRepository([
      CellClimatologyMother.computed({ cell: MADRID_CELL })
    ]);
    const useCase = buildUseCase(repository);

    await useCase.execute(MADRID);
    await useCase.execute({ cell: 'unknown' });

    expect(repository.saved).toEqual([]);
  });
});
