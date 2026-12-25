import { beforeEach, describe, expect, it } from '@jest/globals';

import { DeleteSeedLot } from '../../../../../../src/Contexts/Agro/SeedLots/application/useCases/DeleteSeedLot.js';
import { randomUserId } from '../../../../../../src/Contexts/Auth/domain/UserId.js';
import {
  DomainNotFoundException,
  DomainStaleVersionException
} from '../../../../../../src/Contexts/shared/domain/errors/index.js';
import { gardenAccessOver } from '../../../LocationSharing/fixtures/gardenAccess.js';
import { SeedLotRepositoryMock } from '../../__mocks__/SeedLotRepositoryMock.js';
import { SeedLotFactory } from '../../domain/mothers/SeedLotFactory.js';

describe('DeleteSeedLot', () => {
  let seedLotRepository: SeedLotRepositoryMock;
  let useCase: DeleteSeedLot;

  beforeEach(() => {
    seedLotRepository = new SeedLotRepositoryMock();
    useCase = new DeleteSeedLot({
      gardenAccess: gardenAccessOver({ seedLotRepository }),
      seedLotRepository
    });
  });

  it('keeps the lot stored as deleted', async () => {
    const seedLot = SeedLotFactory.create();
    seedLotRepository.addToStorage(seedLot);

    await useCase.execute(seedLot.id, seedLot.userId, 'ana', [0]);

    expect(seedLotRepository.getStoredPrimitives(seedLot.id)).toMatchObject({
      status: 'deleted',
      version: 1
    });
  });

  it('refuses an outdated version', async () => {
    const seedLot = SeedLotFactory.create();
    seedLotRepository.addToStorage(seedLot);

    await expect(
      useCase.execute(seedLot.id, seedLot.userId, 'ana', [7])
    ).rejects.toBeInstanceOf(DomainStaleVersionException);
  });

  it("answers not found for another user's lot", async () => {
    const seedLot = SeedLotFactory.create();
    seedLotRepository.addToStorage(seedLot);

    await expect(
      useCase.execute(seedLot.id, randomUserId(), 'ana', [0])
    ).rejects.toBeInstanceOf(DomainNotFoundException);
  });
});
