import { beforeEach, describe, expect, it } from '@jest/globals';

import { ListSeedLots } from '../../../../../../src/Contexts/Agro/SeedLots/application/useCases/ListSeedLots.js';
import { random } from '../../../../shared/fixtures/random.js';
import { SeedLotRepositoryMock } from '../../__mocks__/SeedLotRepositoryMock.js';
import { SeedLotFactory } from '../../domain/mothers/SeedLotFactory.js';

describe('ListSeedLots', () => {
  let seedLotRepository: SeedLotRepositoryMock;
  let useCase: ListSeedLots;

  beforeEach(() => {
    seedLotRepository = new SeedLotRepositoryMock();
    useCase = new ListSeedLots({ seedLotRepository });
  });

  it('passes the plant filter, sort and page to the repository unchanged, scoped to the owner', async () => {
    const userId = random.uuid();
    const plantId = random.uuid();

    await useCase.execute(userId, {
      filter: { plantId: { eq: plantId } },
      sort: { createdAt: 'asc' },
      pagination: { page: 2, limit: 10 }
    });

    seedLotRepository.assertListOwnedCalledWith({
      filter: { plantId: { eq: plantId }, userId: { eq: userId } },
      sort: { createdAt: 'asc' },
      pagination: { page: 2, limit: 10 }
    });
  });

  it('scopes the listing to the owner even without options', async () => {
    const userId = random.uuid();

    await useCase.execute(userId);

    seedLotRepository.assertListOwnedCalledWith({
      filter: { userId: { eq: userId } }
    });
  });

  it('returns the owner lots the repository finds', async () => {
    const seedLot = SeedLotFactory.create();
    seedLotRepository.addToStorage(seedLot);
    seedLotRepository.addToStorage(SeedLotFactory.create());

    const page = await useCase.execute(seedLot.userId);

    expect(page.data.map((item) => item.id)).toEqual([seedLot.id]);
  });
});
