import { beforeEach, describe, expect, it } from '@jest/globals';

import { ListSeedLots } from '../../../../../../src/Contexts/Agro/SeedLots/application/useCases/ListSeedLots.js';
import { random } from '../../../../shared/fixtures/random.js';
import { gardenAccessOver } from '../../../LocationSharing/fixtures/gardenAccess.js';
import { SharedGarden } from '../../../LocationSharing/fixtures/SharedGarden.js';
import { SeedLotRepositoryMock } from '../../__mocks__/SeedLotRepositoryMock.js';
import { SeedLotFactory } from '../../domain/mothers/SeedLotFactory.js';

describe('ListSeedLots', () => {
  let seedLotRepository: SeedLotRepositoryMock;
  let useCase: ListSeedLots;

  beforeEach(() => {
    seedLotRepository = new SeedLotRepositoryMock();
    useCase = new ListSeedLots({
      gardenAccess: gardenAccessOver({ seedLotRepository }),
      seedLotRepository
    });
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

  describe('of the owner of a location', () => {
    const PAGE = { page: 2, limit: 10 };
    let garden: SharedGarden;

    beforeEach(() => {
      garden = new SharedGarden();
      useCase = new ListSeedLots(garden);
    });

    it('scopes the listing to the owner and keeps the other filters', async () => {
      const plantId = random.uuid();

      await useCase.execute(garden.editor.id, {
        locationId: garden.shared.id,
        filter: { plantId: { eq: plantId } },
        pagination: PAGE
      });

      garden.seedLotRepository.assertListOwnedCalledWith({
        filter: { plantId: { eq: plantId }, userId: { eq: garden.owner.id } },
        pagination: PAGE
      });
    });

    it('lists the own lots of an owner who names their location', async () => {
      const lot = garden.addSeedLot(garden.owner);
      garden.addSeedLot(garden.editor);

      const page = await useCase.execute(garden.owner.id, {
        locationId: garden.shared.id
      });

      expect(page.data.map(({ id }) => id)).toEqual([lot.id]);
    });

    it('answers an empty page for a location that the user cannot open', async () => {
      garden.addSeedLot(garden.owner);
      garden.addSeedLot(garden.stranger);

      const page = await useCase.execute(garden.stranger.id, {
        locationId: garden.shared.id,
        pagination: PAGE
      });

      expect(page).toEqual({
        data: [],
        pagination: { ...PAGE, totalPages: 0, totalItems: 0 }
      });
    });
  });
});
