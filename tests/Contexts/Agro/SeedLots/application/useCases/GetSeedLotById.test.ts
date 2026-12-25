import { beforeEach, describe, expect, it } from '@jest/globals';

import { GetSeedLotById } from '../../../../../../src/Contexts/Agro/SeedLots/application/useCases/GetSeedLotById.js';
import { randomUserId } from '../../../../../../src/Contexts/Auth/domain/UserId.js';
import { DomainNotFoundException } from '../../../../../../src/Contexts/shared/domain/errors/index.js';
import { random } from '../../../../shared/fixtures/random.js';
import { gardenAccessOver } from '../../../LocationSharing/fixtures/gardenAccess.js';
import { SeedLotRepositoryMock } from '../../__mocks__/SeedLotRepositoryMock.js';
import { SeedLotFactory } from '../../domain/mothers/SeedLotFactory.js';

describe('GetSeedLotById', () => {
  let seedLotRepository: SeedLotRepositoryMock;
  let useCase: GetSeedLotById;

  beforeEach(() => {
    seedLotRepository = new SeedLotRepositoryMock();
    useCase = new GetSeedLotById({
      gardenAccess: gardenAccessOver({ seedLotRepository })
    });
  });

  it('returns a live lot of its owner', async () => {
    const seedLot = SeedLotFactory.full();
    seedLotRepository.addToStorage(seedLot);

    const found = await useCase.execute(seedLot.id, seedLot.userId);

    expect(found.toPrimitives()).toEqual(seedLot.toPrimitives());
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
      (repository: SeedLotRepositoryMock): { id: string; userId: string } => {
        const seedLot = SeedLotFactory.deleted();
        repository.addToStorage(seedLot);
        return { id: seedLot.id, userId: seedLot.userId };
      }
    ],
    [
      "another user's",
      (repository: SeedLotRepositoryMock): { id: string; userId: string } => {
        const seedLot = SeedLotFactory.create();
        repository.addToStorage(seedLot);
        return { id: seedLot.id, userId: randomUserId() };
      }
    ]
  ])('answers not found for a %s lot', async (_case, arrange) => {
    const { id, userId } = arrange(seedLotRepository);

    await expect(useCase.execute(id, userId)).rejects.toBeInstanceOf(
      DomainNotFoundException
    );
  });
});
