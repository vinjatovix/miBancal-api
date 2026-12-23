import { beforeEach, describe, expect, it } from '@jest/globals';

import { GetSeedLotGerminationRatio } from '../../../../../../src/Contexts/Agro/SeedLots/application/useCases/GetSeedLotGerminationRatio.js';
import { DomainNotFoundException } from '../../../../../../src/Contexts/shared/domain/errors/index.js';
import { random } from '../../../../shared/fixtures/random.js';
import { gardenAccessOver } from '../../../LocationSharing/fixtures/gardenAccess.js';
import { SeedLotRepositoryMock } from '../../__mocks__/SeedLotRepositoryMock.js';
import { SownSeedReaderMock } from '../../__mocks__/SownSeedReaderMock.js';
import { SeedLotFactory } from '../../domain/mothers/SeedLotFactory.js';
import { SownSeedFactory } from '../../domain/mothers/SownSeedFactory.js';

const HOLE_ID = '1c2d3e4f-0000-4000-8000-000000000001';

describe('GetSeedLotGerminationRatio', () => {
  let seedLotRepository: SeedLotRepositoryMock;
  let sownSeedReader: SownSeedReaderMock;
  let useCase: GetSeedLotGerminationRatio;

  beforeEach(() => {
    seedLotRepository = new SeedLotRepositoryMock();
    sownSeedReader = new SownSeedReaderMock();
    useCase = new GetSeedLotGerminationRatio({
      gardenAccess: gardenAccessOver({ seedLotRepository }),
      sownSeedReader
    });
  });

  it('reads the seeds sown from the lot of its owner and counts them', async () => {
    const seedLot = SeedLotFactory.create();
    seedLotRepository.addToStorage(seedLot);
    sownSeedReader.given(
      SownSeedFactory.germinated(),
      SownSeedFactory.removedAs('not_germinated')
    );

    const ratio = await useCase.execute(
      { id: seedLot.id, withHoles: false },
      seedLot.userId
    );

    expect(ratio).toMatchObject({
      seedLotId: seedLot.id,
      sown: 2,
      germinated: 1,
      notGerminated: 1,
      percentage: 50
    });
    expect(sownSeedReader.calls).toEqual([
      { seedLotId: seedLot.id, userId: seedLot.userId }
    ]);
  });

  it('adds the hole breakdown when asked for', async () => {
    const seedLot = SeedLotFactory.create();
    seedLotRepository.addToStorage(seedLot);
    sownSeedReader.given(SownSeedFactory.germinated({ holeId: HOLE_ID }));

    const ratio = await useCase.execute(
      { id: seedLot.id, withHoles: true },
      seedLot.userId
    );

    expect(ratio.batches[0]?.holes).toEqual([
      { holeId: HOLE_ID, sown: 1, germinated: 1 }
    ]);
  });

  it.each([
    [
      'missing',
      (): { id: string; userId: string } => ({
        id: random.uuid(),
        userId: random.uuid()
      })
    ],
    [
      'deleted',
      (repository: SeedLotRepositoryMock) => {
        const seedLot = SeedLotFactory.deleted();
        repository.addToStorage(seedLot);
        return { id: seedLot.id, userId: seedLot.userId };
      }
    ],
    [
      'of another user',
      (repository: SeedLotRepositoryMock) => {
        const seedLot = SeedLotFactory.create();
        repository.addToStorage(seedLot);
        return { id: seedLot.id, userId: random.uuid() };
      }
    ]
  ])(
    'reports a %s lot as not found without reading any seed',
    async (_case, lotOf) => {
      const { id, userId } = lotOf(seedLotRepository);

      await expect(
        useCase.execute({ id, withHoles: false }, userId)
      ).rejects.toThrow(DomainNotFoundException);
      expect(sownSeedReader.calls).toEqual([]);
    }
  );
});
