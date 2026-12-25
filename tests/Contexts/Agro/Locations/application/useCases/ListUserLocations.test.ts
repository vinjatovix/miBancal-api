import { ListUserLocations } from '../../../../../../src/Contexts/Agro/Locations/application/useCases/ListUserLocations.js';
import { AccountNameReaderFake } from '../../../../Auth/__mocks__/AccountNameReaderFake.js';
import { random } from '../../../../shared/fixtures/random.js';
import { LocationAccessRepositoryMock } from '../../../LocationSharing/__mocks__/LocationAccessRepositoryMock.js';
import { SharedGarden } from '../../../LocationSharing/fixtures/SharedGarden.js';
import { LocationRepositoryMock } from '../../__mocks__/LocationRepositoryMock.js';

describe('ListUserLocations', () => {
  let repository: LocationRepositoryMock;
  let useCase: ListUserLocations;

  beforeEach(() => {
    repository = new LocationRepositoryMock();
    useCase = new ListUserLocations({
      locationAccessRepository: new LocationAccessRepositoryMock(),
      accountNameReader: new AccountNameReaderFake(),
      locationRepository: repository
    });
  });

  it('forces the owner filter to the given userId, overriding any client filter', async () => {
    const userId = random.uuid();

    await useCase.execute(userId, {
      pagination: { page: 1, limit: 10 }
    });

    repository.assertFindAllHasBeenCalledWith({
      pagination: { page: 1, limit: 10 },
      filter: { userId: { eq: userId } }
    });
  });

  it('passes sort through untouched', async () => {
    const userId = random.uuid();

    await useCase.execute(userId, {
      sort: { name: 'asc' },
      pagination: { page: 1, limit: 10 }
    });

    repository.assertFindAllHasBeenCalledWith({
      sort: { name: 'asc' },
      pagination: { page: 1, limit: 10 },
      filter: { userId: { eq: userId } }
    });
  });

  it('reads own and shared locations together when someone shares one', async () => {
    const garden = new SharedGarden();
    const accountNameReader = new AccountNameReaderFake().know(garden.owner);

    const page = await new ListUserLocations({
      ...garden,
      accountNameReader
    }).execute(garden.editor.id, {
      sort: { name: 'asc' },
      pagination: { page: 1, limit: 10 }
    });

    expect(garden.locationRepository.listedOwnedOrShared).toEqual([
      {
        userId: garden.editor.id,
        sharedIds: [garden.shared.id],
        options: { sort: { name: 'asc' }, pagination: { page: 1, limit: 10 } }
      }
    ]);
    expect(
      page.data.map(({ location, permission, ownerUsername }) => [
        location.id,
        permission,
        ownerUsername
      ])
    ).toEqual([
      [garden.shared.id, 'editor', garden.owner.username],
      [garden.editorsOwn.id, 'owner', undefined]
    ]);
    expect(accountNameReader.calls).toEqual(['usernamesOf']);
  });

  it('never lets a filter of the client widen the scope', async () => {
    const garden = new SharedGarden();
    const accountNameReader = new AccountNameReaderFake();
    const widened = {
      filter: { userId: { eq: garden.owner.id } },
      pagination: { page: 1, limit: 10 }
    };

    const page = await new ListUserLocations({
      ...garden,
      accountNameReader
    }).execute(garden.editor.id, widened);

    expect(page.data.map(({ location }) => location.id)).not.toContain(
      garden.unshared.id
    );
    expect(garden.locationRepository.listedOwnedOrShared[0]?.options).toEqual({
      pagination: { page: 1, limit: 10 }
    });
  });
});
