import { beforeEach, describe, expect, it } from '@jest/globals';

import { UpdateSeedLot } from '../../../../../../src/Contexts/Agro/SeedLots/application/useCases/UpdateSeedLot.js';
import { randomUserId } from '../../../../../../src/Contexts/Auth/domain/UserId.js';
import {
  DomainNotFoundException,
  DomainStaleVersionException
} from '../../../../../../src/Contexts/shared/domain/errors/index.js';
import { gardenAccessOver } from '../../../LocationSharing/fixtures/gardenAccess.js';
import { SeedLotRepositoryMock } from '../../__mocks__/SeedLotRepositoryMock.js';
import { SeedLotFactory } from '../../domain/mothers/SeedLotFactory.js';

describe('UpdateSeedLot', () => {
  let seedLotRepository: SeedLotRepositoryMock;
  let useCase: UpdateSeedLot;

  beforeEach(() => {
    seedLotRepository = new SeedLotRepositoryMock();
    useCase = new UpdateSeedLot({
      gardenAccess: gardenAccessOver({ seedLotRepository }),
      seedLotRepository
    });
  });

  it('changes only the sent fields and moves the version on', async () => {
    const seedLot = SeedLotFactory.full();
    seedLotRepository.addToStorage(seedLot);

    const updated = await useCase.execute(
      SeedLotFactory.updateInput(seedLot, {
        supplier: null,
        expiresAt: '2029-06-30'
      }),
      'ana',
      [0]
    );

    const stored = seedLotRepository.getStoredPrimitives(seedLot.id);
    expect(stored).not.toHaveProperty('supplier');
    expect(stored).toMatchObject({
      expiresAt: '2029-06-30',
      variety: 'Maravilla de las cuatro estaciones',
      version: 1
    });
    expect(updated.version).toBe(1);
  });

  it('keeps the version when nothing changes', async () => {
    const seedLot = SeedLotFactory.full();
    seedLotRepository.addToStorage(seedLot);

    const updated = await useCase.execute(
      SeedLotFactory.updateInput(seedLot, { origin: 'purchased' }),
      'ana',
      [0]
    );

    expect(updated.version).toBe(0);
  });

  it('refuses an outdated version', async () => {
    const seedLot = SeedLotFactory.create();
    seedLotRepository.addToStorage(seedLot);

    await expect(
      useCase.execute(
        SeedLotFactory.updateInput(seedLot, { variety: 'Romana' }),
        'ana',
        [3]
      )
    ).rejects.toBeInstanceOf(DomainStaleVersionException);
    seedLotRepository.assertUpdateNotCalled();
  });

  it("answers not found for another user's lot", async () => {
    const seedLot = SeedLotFactory.create();
    seedLotRepository.addToStorage(seedLot);

    await expect(
      useCase.execute(
        { ...SeedLotFactory.updateInput(seedLot), userId: randomUserId() },
        'ana',
        [0]
      )
    ).rejects.toBeInstanceOf(DomainNotFoundException);
  });
});
