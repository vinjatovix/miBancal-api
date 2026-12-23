import {
  DeleteSeedLot,
  GetSeedLotById,
  GetSeedLotGerminationRatio,
  UpdateSeedLot
} from '../../../../../../src/Contexts/Agro/SeedLots/application/useCases/index.js';
import type { UserSessionInfo } from '../../../../../../src/Contexts/Auth/application/index.js';
import {
  DomainForbiddenException,
  DomainNotFoundException
} from '../../../../../../src/Contexts/shared/domain/errors/index.js';
import { SharedGarden } from '../../../LocationSharing/fixtures/SharedGarden.js';
import { SownSeedReaderMock } from '../../__mocks__/SownSeedReaderMock.js';

const STALE = [7];

describe('seed lot use cases in a shared garden', () => {
  let garden: SharedGarden;
  let sownSeedReader: SownSeedReaderMock;

  const actionsOf = (user: UserSessionInfo) => {
    const dependencies = { ...garden, sownSeedReader };
    const { id } = garden.addSeedLot(garden.owner);

    return {
      read: () => new GetSeedLotById(dependencies).execute(id, user.id),
      update: () =>
        new UpdateSeedLot(dependencies).execute(
          { id, userId: user.id, notes: 'Otra nota' },
          user.username,
          STALE
        ),
      remove: () =>
        new DeleteSeedLot(dependencies).execute(
          id,
          user.id,
          user.username,
          STALE
        ),
      germination: () =>
        new GetSeedLotGerminationRatio(dependencies).execute(
          { id, withHoles: false },
          user.id
        )
    };
  };

  beforeEach(() => {
    garden = new SharedGarden();
    sownSeedReader = new SownSeedReaderMock();
  });

  it('lets an editor read a live lot of the owner', async () => {
    const seedLot = await actionsOf(garden.editor).read();

    expect(seedLot.userId).toBe(garden.owner.id);
  });

  it('forbids an editor the rest, even with an outdated version', async () => {
    const { update, remove, germination } = actionsOf(garden.editor);

    for (const attempt of [update, remove, germination]) {
      await expect(attempt()).rejects.toThrow(DomainForbiddenException);
    }
    garden.seedLotRepository.assertUpdateNotCalled();
    expect(sownSeedReader.calls).toEqual([]);
  });

  it('finds nothing for a stranger or once the access ends', async () => {
    const formerEditor = actionsOf(garden.editor);
    await garden.endAccess();

    for (const attempt of [
      ...Object.values(actionsOf(garden.stranger)),
      ...Object.values(formerEditor)
    ]) {
      await expect(attempt()).rejects.toThrow(DomainNotFoundException);
    }
  });
});
