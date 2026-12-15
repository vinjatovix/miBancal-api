import { beforeEach, describe, expect, it } from '@jest/globals';

import { CreateSeedLot } from '../../../../../../src/Contexts/Agro/SeedLots/application/useCases/CreateSeedLot.js';
import { rejectedArgumentErrorsOf } from '../../../../shared/fixtures/invalidArgumentErrorsOf.js';
import { PlantRepositoryMock } from '../../../Plants/__mocks__/PlantRepositoryMock.js';
import { PlantFactory } from '../../../Plants/domain/mothers/PlantFactory.js';
import { SeedLotRepositoryMock } from '../../__mocks__/SeedLotRepositoryMock.js';
import { SeedLotFactory } from '../../domain/mothers/SeedLotFactory.js';

describe('CreateSeedLot', () => {
  let seedLotRepository: SeedLotRepositoryMock;
  let plantRepository: PlantRepositoryMock;
  let useCase: CreateSeedLot;

  beforeEach(() => {
    seedLotRepository = new SeedLotRepositoryMock();
    plantRepository = new PlantRepositoryMock();
    useCase = new CreateSeedLot({ seedLotRepository, plantRepository });
  });

  it('registers a lot of a live plant for its owner', async () => {
    const plant = PlantFactory.random();
    plantRepository.addToStorage(plant);
    const input = SeedLotFactory.createInput({ plantId: plant.id });

    const seedLot = await useCase.execute(input, 'ana');

    expect(seedLotRepository.getStoredPrimitives(input.id)).toMatchObject({
      id: input.id,
      userId: input.userId,
      plantId: plant.id,
      origin: 'purchased',
      version: 0
    });
    expect(seedLot.version).toBe(0);
  });

  it('refuses an unknown plant on the plant field', async () => {
    const errors = await rejectedArgumentErrorsOf(
      useCase.execute(SeedLotFactory.createInput(), 'ana')
    );

    expect(errors).toHaveProperty('plantId');
    seedLotRepository.assertSaveNotCalled();
  });

  it('refuses a retired plant on the plant field', async () => {
    const plant = PlantFactory.random({ deletedAt: new Date() });
    plantRepository.addToStorage(plant);

    const errors = await rejectedArgumentErrorsOf(
      useCase.execute(SeedLotFactory.createInput({ plantId: plant.id }), 'ana')
    );

    expect(errors).toHaveProperty('plantId');
  });
});
