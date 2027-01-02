import type { Mock } from 'vitest';

import {
  CopyBed,
  CreateBed,
  DeleteBed,
  GetBedById,
  UpdateBed
} from '../../../../../../src/Contexts/Agro/Beds/application/useCases/index.js';
import type { Bed } from '../../../../../../src/Contexts/Agro/Beds/domain/entities/Bed.js';
import { CropSpatialService } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/services/CropSpatialService.js';
import type { UserSessionInfo } from '../../../../../../src/Contexts/Auth/application/index.js';
import {
  DomainConflictException,
  DomainNotFoundException,
  DomainStaleVersionException
} from '../../../../../../src/Contexts/shared/domain/errors/index.js';
import type { DomainEvent } from '../../../../../../src/Contexts/shared/domain/events/index.js';
import { PositiveNumber } from '../../../../../../src/Contexts/shared/domain/valueObject/PositiveNumber.js';
import { Coordinates } from '../../../../../../src/shared/domain/value-objects/Coordinates.js';
import { UnitOfWorkMock } from '../../../../shared/__mocks__/UnitOfWorkMock.js';
import { random } from '../../../../shared/fixtures/random.js';
import { GreenhouseRepositoryMock } from '../../../Greenhouses/__mocks__/GreenhouseRepositoryMock.js';
import { SharedGarden } from '../../../LocationSharing/fixtures/SharedGarden.js';
import { CropStartLogMock } from '../../../PlantInstances/__mocks__/CropStartLogMock.js';
import { SeedLotLookupMock } from '../../../PlantInstances/__mocks__/SeedLotLookupMock.js';

const CURRENT = [0];
const STALE = [7];
const DIFFERENT_OWNER = { errors: { conflictType: 'differentOwner' } };

describe('bed use cases in a shared garden', () => {
  let garden: SharedGarden;
  let seedLotLookup: SeedLotLookupMock;
  let publish: Mock;

  const dependencies = () => ({
    ...garden,
    cropSpatialService: new CropSpatialService(),
    greenhouseRepository: new GreenhouseRepositoryMock(),
    unitOfWork: new UnitOfWorkMock(),
    eventBus: { publish, subscribe: vi.fn() },
    seedLotLookup,
    cropStartLog: new CropStartLogMock(),
    clock: () => new Date()
  });

  const update = (
    bed: Bed,
    user: UserSessionInfo,
    changes: {
      name?: string;
      locationId?: string;
      width?: number;
      position?: { x: number; y: number };
    },
    versions = CURRENT
  ): ReturnType<UpdateBed['execute']> =>
    new UpdateBed(dependencies()).execute(
      { id: bed.id, ...changes },
      user,
      versions
    );

  const copyTo = (
    bed: Bed,
    user: UserSessionInfo,
    x: number,
    id: string = random.uuid()
  ): ReturnType<CopyBed['execute']> =>
    new CopyBed(dependencies()).execute(
      {
        bedId: bed.id,
        includeCrops: true,
        copies: [{ id, position: { x, y: 0 } }]
      },
      user
    );

  const create = (
    locationId: string,
    user: UserSessionInfo
  ): ReturnType<CreateBed['execute']> =>
    new CreateBed(dependencies()).execute(
      {
        id: random.uuid(),
        locationId,
        userId: user.id,
        name: 'Bancal nuevo',
        width: 100,
        height: 100,
        depth: 30
      },
      user.username
    );

  const smallBed = (x?: number): Bed =>
    garden.addBed(garden.shared, {
      width: PositiveNumber.create(100),
      height: PositiveNumber.create(100),
      ...(x !== undefined && { position: { x, y: 0 }, rotation: 0 })
    });

  beforeEach(() => {
    garden = new SharedGarden();
    seedLotLookup = new SeedLotLookupMock();
    publish = vi.fn().mockResolvedValue(undefined);
  });

  it('stores the bed of an editor as the owner’s, with the editor as author', async () => {
    const bed = await create(garden.shared.id, garden.editor);

    expect(bed.userId).toBe(garden.owner.id);
    expect(bed.metadata.createdBy).toBe(garden.editor.username);
  });

  it('gives an editor the bed with its crops', async () => {
    const bed = garden.addBed(garden.shared);
    const crop = garden.addCrop(bed);

    const read = await new GetBedById(dependencies()).execute(
      bed.id,
      garden.editor,
      { embedCrops: true, embedLocation: true }
    );

    expect(read.cropIds).toEqual([crop.id]);
    expect(read.location?.name).toBe(garden.shared.name);
  });

  it('announces the deletion of an editor with the owner of the bed', async () => {
    const bed = garden.addBed(garden.shared);

    await new DeleteBed(dependencies()).execute(bed.id, garden.editor, CURRENT);

    const [[events]] = publish.mock.calls as [[DomainEvent[]]];
    expect(events.map(({ payload }) => payload)).toMatchObject([
      { ownerId: garden.owner.id, deletedBy: garden.editor.username }
    ]);
  });

  it('refuses an editor a bed smaller than its crops', async () => {
    const bed = smallBed();
    garden.addCrop(bed, { position: new Coordinates(90, 50) });

    await expect(update(bed, garden.editor, { width: 50 })).rejects.toThrow(
      DomainConflictException
    );
    garden.bedRepository.assertUpdateNotCalled();
  });

  it('refuses an editor a position over another bed of the owner', async () => {
    const bed = smallBed(0);
    smallBed(200);

    await expect(
      update(bed, garden.editor, { position: { x: 250, y: 0 } })
    ).rejects.toThrow(DomainConflictException);
    garden.bedRepository.assertUpdateNotCalled();
  });

  it('refuses an editor a copy over another bed of the owner', async () => {
    const original = smallBed(0);
    smallBed(200);

    await expect(copyTo(original, garden.editor, 250)).rejects.toThrow(
      DomainConflictException
    );
  });

  it('copies the bed and its crops for the owner when an editor asks', async () => {
    const original = smallBed(0);
    garden.addCrop(original);

    const { copies } = await copyTo(original, garden.editor, 300);

    const [copied] = copies;
    expect(copied?.bed.userId).toBe(garden.owner.id);
    expect(copied?.bed.metadata.createdBy).toBe(garden.editor.username);
    expect(
      await garden.plantInstanceRepository.findActiveByBedId(
        copied?.bed.id ?? '',
        garden.owner.id
      )
    ).toHaveLength(1);
  });

  it.each<[string, (world: SharedGarden) => [Bed, UserSessionInfo, string]]>([
    [
      'the editor’s own location',
      (world) => [world.addBed(world.shared), world.editor, world.editorsOwn.id]
    ],
    [
      'the shared location, from the editor’s own',
      (world) => [world.addBed(world.editorsOwn), world.editor, world.shared.id]
    ]
  ])(
    'refuses to move a bed to %s before looking at its version',
    async (_case, moveIn) => {
      const [bed, user, locationId] = moveIn(garden);

      await expect(
        update(bed, user, { locationId }, STALE)
      ).rejects.toMatchObject(DIFFERENT_OWNER);
      garden.bedRepository.assertUpdateNotCalled();
    }
  );

  it('finds no destination in an unshared location of the owner', async () => {
    const bed = garden.addBed(garden.shared);

    await expect(
      update(bed, garden.editor, { locationId: garden.unshared.id }, STALE)
    ).rejects.toThrow(DomainNotFoundException);
  });

  it('refuses an editor an outdated version', async () => {
    const bed = garden.addBed(garden.shared);

    await expect(
      update(bed, garden.editor, { name: 'Otro' }, STALE)
    ).rejects.toThrow(DomainStaleVersionException);
  });

  it('finds nothing for a stranger or in an unshared location of the owner', async () => {
    const attempts = [
      { bed: smallBed(0), user: garden.stranger, place: garden.shared },
      {
        bed: garden.addBed(garden.unshared),
        user: garden.editor,
        place: garden.unshared
      }
    ].flatMap(({ bed, user, place }) => [
      create(place.id, user),
      new GetBedById(dependencies()).execute(bed.id, user),
      update(bed, user, { name: 'Otro' }, STALE),
      copyTo(bed, user, 500),
      new DeleteBed(dependencies()).execute(bed.id, user, STALE)
    ]);

    for (const outcome of await Promise.allSettled(attempts)) {
      expect(outcome.status === 'rejected' && outcome.reason).toBeInstanceOf(
        DomainNotFoundException
      );
    }
  });
});
