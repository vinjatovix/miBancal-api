import type { Mock } from 'vitest';

import {
  DeleteLocation,
  GetLocationById,
  GetLocationLayout,
  UpdateLocation,
  UpdateLocationLayout
} from '../../../../../../src/Contexts/Agro/Locations/application/useCases/index.js';
import type { UserSessionInfo } from '../../../../../../src/Contexts/Auth/application/index.js';
import {
  DomainConflictException,
  DomainForbiddenException,
  DomainNotFoundException
} from '../../../../../../src/Contexts/shared/domain/errors/index.js';
import { AccountNameReaderFake } from '../../../../Auth/__mocks__/index.js';
import { UnitOfWorkMock } from '../../../../shared/__mocks__/UnitOfWorkMock.js';
import { GreenhouseRepositoryMock } from '../../../Greenhouses/__mocks__/GreenhouseRepositoryMock.js';
import { InvitedEmailRepositoryMock } from '../../../LocationSharing/__mocks__/InvitedEmailRepositoryMock.js';
import { SharedGarden } from '../../../LocationSharing/fixtures/SharedGarden.js';

const CURRENT = [0];
const STALE = [7];

describe('location use cases in a shared garden', () => {
  let garden: SharedGarden;
  let publish: Mock;

  const dependencies = () => ({
    ...garden,
    invitedEmailRepository: new InvitedEmailRepositoryMock(),
    accountNameReader: new AccountNameReaderFake().know(garden.owner),
    greenhouseRepository: new GreenhouseRepositoryMock(),
    unitOfWork: new UnitOfWorkMock(),
    eventBus: { publish, subscribe: vi.fn() }
  });

  const read = (
    id: string,
    user: UserSessionInfo,
    include?: string
  ): ReturnType<GetLocationById['execute']> =>
    new GetLocationById(dependencies()).execute(id, user.id, include);

  const readLayout = (
    id: string,
    user: UserSessionInfo
  ): ReturnType<GetLocationLayout['execute']> =>
    new GetLocationLayout(dependencies()).execute(id, user.id);

  const rename = (
    id: string,
    user: UserSessionInfo,
    name = 'Huerta nueva'
  ): ReturnType<UpdateLocation['execute']> =>
    new UpdateLocation(dependencies()).execute(
      { id, userId: user.id, name },
      user.username,
      CURRENT
    );

  const placeBed = (
    locationId: string,
    user: UserSessionInfo,
    bed: { id: string },
    x = 0
  ): ReturnType<UpdateLocationLayout['execute']> =>
    new UpdateLocationLayout(dependencies()).execute(
      {
        locationId,
        userId: user.id,
        beds: [{ id: bed.id, position: { x, y: 0 } }],
        greenhouses: []
      },
      user,
      CURRENT
    );

  const remove = (
    id: string,
    user: UserSessionInfo,
    versions = CURRENT
  ): Promise<void> =>
    new DeleteLocation(dependencies()).execute(
      id,
      user.id,
      user.username,
      versions
    );

  beforeEach(() => {
    garden = new SharedGarden();
    publish = vi.fn().mockResolvedValue(undefined);
  });

  it('gives an editor the location with its beds, the permission and the name of the owner', async () => {
    const bed = garden.addBed(garden.shared);

    const result = await read(garden.shared.id, garden.editor, 'beds');

    expect(result).toMatchObject({
      permission: 'editor',
      ownerUsername: garden.owner.username
    });
    expect(result.beds?.map(({ id }) => id)).toEqual([bed.id]);
  });

  it('gives the owner the permission without naming them', async () => {
    const result = await read(garden.shared.id, garden.owner);

    expect(result.permission).toBe('owner');
    expect(result).not.toHaveProperty('ownerUsername');
  });

  it('gives an editor the same layout as the owner', async () => {
    garden.addCrop(
      garden.addBed(garden.shared, { position: { x: 10, y: 10 }, rotation: 0 })
    );

    const forEditor = await readLayout(garden.shared.id, garden.editor);

    expect(forEditor.layout.placedBeds[0]?.crops).toHaveLength(1);
    expect(forEditor).toEqual(await readLayout(garden.shared.id, garden.owner));
  });

  it('lets an editor rename the location and names them as author', async () => {
    const { location, permission } = await rename(
      garden.shared.id,
      garden.editor
    );

    expect(permission).toBe('editor');
    expect(location.userId).toBe(garden.owner.id);
    expect(location.metadata.updatedBy).toBe(garden.editor.username);
  });

  it('refuses an editor the name of another location of the owner', async () => {
    await expect(
      rename(garden.shared.id, garden.editor, garden.unshared.name)
    ).rejects.toThrow(DomainConflictException);
  });

  it('allows an editor a name that only their own location uses', async () => {
    await expect(
      rename(garden.shared.id, garden.editor, garden.editorsOwn.name)
    ).resolves.toBeDefined();
  });

  it('lets an editor place the beds of the owner', async () => {
    const bed = garden.addBed(garden.shared);

    const { layout } = await placeBed(garden.shared.id, garden.editor, bed);

    expect(layout.placedBeds.map(({ id }) => id)).toEqual([bed.id]);
    expect(garden.bedRepository.canvasStateCalls[0]?.[0]?.userId).toBe(
      garden.owner.id
    );
  });

  it('refuses an editor a layout that overlaps the beds of the owner', async () => {
    garden.addBed(garden.shared, { position: { x: 0, y: 0 }, rotation: 0 });
    const bed = garden.addBed(garden.shared);

    await expect(
      placeBed(garden.shared.id, garden.editor, bed, 10)
    ).rejects.toThrow(DomainConflictException);
    expect(garden.bedRepository.canvasStateCalls).toEqual([]);
  });

  it('forbids an editor to delete the location, even with an outdated version', async () => {
    await expect(
      remove(garden.shared.id, garden.editor, STALE)
    ).rejects.toThrow(DomainForbiddenException);

    garden.locationRepository.assertUpdateNotCalled();
    expect(publish).not.toHaveBeenCalled();
  });

  it.each<[string, (id: string, user: UserSessionInfo) => Promise<unknown>]>([
    ['read', read],
    ['read the layout of', readLayout],
    ['rename', rename],
    ['arrange', (id, user) => placeBed(id, user, garden.addBed(garden.shared))],
    ['delete', (id, user) => remove(id, user, STALE)]
  ])(
    'finds nothing to %s for a stranger or in an unshared location of the owner',
    async (_action, act) => {
      await expect(act(garden.shared.id, garden.stranger)).rejects.toThrow(
        DomainNotFoundException
      );
      await expect(act(garden.unshared.id, garden.editor)).rejects.toThrow(
        DomainNotFoundException
      );
      garden.locationRepository.assertUpdateNotCalled();
    }
  );
});
