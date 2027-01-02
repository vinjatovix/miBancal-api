import type { Mock } from 'vitest';

import type { Bed } from '../../../../../../src/Contexts/Agro/Beds/domain/entities/Bed.js';
import {
  PlacePlantInstance,
  PlacePlantInstanceBatch,
  RemovePlantInstance,
  RemovePlantInstanceBatch,
  TransplantPlantInstances,
  UpdatePlantInstance,
  UpdatePlantInstanceBatch
} from '../../../../../../src/Contexts/Agro/PlantInstances/application/useCases/index.js';
import type { PlantInstance } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/entities/PlantInstance.js';
import { CropEndReason } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/entities/types/index.js';
import { CropSpatialService } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/services/CropSpatialService.js';
import type { Plant } from '../../../../../../src/Contexts/Agro/Plants/domain/entities/Plant.js';
import { randomSeedLotId } from '../../../../../../src/Contexts/Agro/SeedLots/domain/SeedLotId.js';
import type { UserSessionInfo } from '../../../../../../src/Contexts/Auth/application/index.js';
import type { EventBus } from '../../../../../../src/Contexts/shared/application/eventBus/index.js';
import {
  DomainConflictException,
  DomainNotFoundException,
  DomainStaleVersionException,
  InvalidArgumentException
} from '../../../../../../src/Contexts/shared/domain/errors/index.js';
import { PositiveNumber } from '../../../../../../src/Contexts/shared/domain/valueObject/PositiveNumber.js';
import { Coordinates } from '../../../../../../src/shared/domain/value-objects/Coordinates.js';
import { UnitOfWorkMock } from '../../../../shared/__mocks__/UnitOfWorkMock.js';
import { random } from '../../../../shared/fixtures/random.js';
import { SharedGarden } from '../../../LocationSharing/fixtures/SharedGarden.js';
import { PlantRepositoryMock } from '../../../Plants/__mocks__/PlantRepositoryMock.js';
import { PlantFactory } from '../../../Plants/domain/mothers/PlantFactory.js';
import { CropMoveLogMock } from '../../__mocks__/CropMoveLogMock.js';
import { CropStartLogMock } from '../../__mocks__/CropStartLogMock.js';
import { SeedLotLookupMock } from '../../__mocks__/SeedLotLookupMock.js';
import { ThinningLogMock } from '../../__mocks__/ThinningLogMock.js';

const DAY = '2026-06-10';
const STALE_VERSION = 7;
const DIFFERENT_OWNER = { errors: { conflictType: 'differentOwner' } };
const BY_MISTAKE = { reason: CropEndReason.MISTAKE } as const;

describe('crop use cases in a shared garden', () => {
  let garden: SharedGarden;
  let plant: Plant;
  let plantRepository: PlantRepositoryMock;
  let seedLotLookup: SeedLotLookupMock;
  let publish: Mock<EventBus['publish']>;
  let follow: Mock;
  let cropStartLog: CropStartLogMock;
  let bed: Bed;

  const dependencies = () => ({
    ...garden,
    plantRepository,
    seedLotLookup,
    cropSpatialService: new CropSpatialService(),
    cropMoveFollower: { follow },
    cropStartLog,
    thinningLog: new ThinningLogMock(),
    cropMoveLog: new CropMoveLogMock(),
    clock: () => new Date(),
    unitOfWork: new UnitOfWorkMock(),
    eventBus: { publish, subscribe: vi.fn() }
  });

  const bedIn = (location = garden.shared): Bed =>
    garden.addBed(location, {
      width: PositiveNumber.create(200),
      height: PositiveNumber.create(200)
    });

  const cropIn = (target: Bed, x = 20): PlantInstance =>
    garden.addCrop(target, {
      plantId: plant.id,
      position: new Coordinates(x, 20)
    });

  const newCrop = (x = 100) => ({
    id: random.uuid(),
    plantId: plant.id,
    sownAt: DAY,
    position: { x, y: 100 }
  });

  const itemOf = ({ id, version }: PlantInstance) => ({ id, version });

  const place = (
    user: UserSessionInfo,
    crop: ReturnType<typeof newCrop> & { seedLotId?: string },
    target = bed
  ): Promise<PlantInstance> =>
    new PlacePlantInstance(dependencies()).execute(
      { ...crop, bedId: target.id },
      user
    );

  const placeBatch = (
    user: UserSessionInfo,
    items: Array<ReturnType<typeof newCrop> & { seedLotId?: string }>,
    target = bed
  ): Promise<PlantInstance[]> =>
    new PlacePlantInstanceBatch(dependencies()).execute(
      { bedId: target.id, items },
      user
    );

  const move = (
    user: UserSessionInfo,
    crop: PlantInstance,
    x: number,
    version = crop.version
  ): Promise<PlantInstance> =>
    new UpdatePlantInstance(dependencies()).execute(
      { id: crop.id, position: { x, y: 20 } },
      user,
      [version]
    );

  const moveBatch = (
    user: UserSessionInfo,
    items: Array<{
      id: string;
      version: number;
      position?: { x: number; y: number };
    }>
  ): Promise<PlantInstance[]> =>
    new UpdatePlantInstanceBatch(dependencies()).execute({ items }, user);

  const remove = (
    user: UserSessionInfo,
    crop: PlantInstance,
    version = crop.version
  ): Promise<void> =>
    new RemovePlantInstance(dependencies()).execute(
      crop.id,
      user,
      [version],
      BY_MISTAKE
    );

  const removeBatch = (
    user: UserSessionInfo,
    items: Array<{ id: string; version: number }>
  ): Promise<void> =>
    new RemovePlantInstanceBatch(dependencies()).execute(
      { items: items.map((item) => ({ ...item, ...BY_MISTAKE })) },
      user
    );

  const transplant = (
    user: UserSessionInfo,
    target: Bed,
    items: Array<{ id: string; version: number }>
  ): Promise<PlantInstance[]> =>
    new TransplantPlantInstances(dependencies()).execute(
      {
        transplantedAt: DAY,
        items: items.map((item) => ({ ...item, bedId: target.id }))
      },
      user
    );

  const announcedOwners = (): string[] =>
    publish.mock.calls.flatMap(([events]) =>
      events.map(({ payload }) => (payload as { ownerId: string }).ownerId)
    );

  beforeEach(() => {
    garden = new SharedGarden();
    plant = PlantFactory.withMinSpacing(20);
    plantRepository = new PlantRepositoryMock();
    plantRepository.addToStorage(plant);
    seedLotLookup = new SeedLotLookupMock();
    publish = vi.fn().mockResolvedValue(undefined);
    follow = vi.fn().mockResolvedValue(undefined);
    cropStartLog = new CropStartLogMock();
    bed = bedIn();
  });

  it('stores the crops of an editor as the owner’s, with the editor as author', async () => {
    const crops = [
      await place(garden.editor, newCrop(100)),
      ...(await placeBatch(garden.editor, [newCrop(160)]))
    ];

    for (const crop of crops) {
      expect(crop.userId).toBe(garden.owner.id);
      expect(crop.metadata.createdBy).toBe(garden.editor.username);
    }
  });

  it('tells the log of the owner the plantings of an editor', async () => {
    const boughtCrop = (x: number) => ({
      ...newCrop(x),
      boughtSeedling: { plantedAt: DAY }
    });

    await place(garden.editor, boughtCrop(100));
    await placeBatch(garden.editor, [boughtCrop(160)]);

    const report = {
      ownerId: garden.owner.id,
      actor: garden.editor.username,
      crops: [{ after: { type: 'seedlingPlanting', bedId: bed.id } }]
    };
    expect(cropStartLog.reports).toMatchObject([report, report]);
  });

  it('refuses an editor a place that a crop of the owner takes', async () => {
    cropIn(bed, 20);
    const other = cropIn(bed, 80);
    const taken = { ...newCrop(), position: { x: 22, y: 20 } };

    for (const attempt of [
      place(garden.editor, taken),
      placeBatch(garden.editor, [taken]),
      move(garden.editor, other, 22),
      moveBatch(garden.editor, [
        { ...itemOf(other), position: { x: 22, y: 20 } }
      ])
    ]) {
      await expect(attempt).rejects.toThrow(DomainConflictException);
    }
  });

  it('lets an editor sow from a seed lot of the owner and not from their own', async () => {
    const ownersLot = randomSeedLotId();
    const editorsLot = randomSeedLotId();
    seedLotLookup.given(
      { id: ownersLot, plantId: plant.id, userId: garden.owner.id },
      { id: editorsLot, plantId: plant.id, userId: garden.editor.id }
    );

    const sown = await place(garden.editor, {
      ...newCrop(),
      seedLotId: ownersLot
    });

    expect(sown.seedLotId).toBe(ownersLot);
    await expect(
      place(garden.editor, { ...newCrop(160), seedLotId: editorsLot })
    ).rejects.toThrow(InvalidArgumentException);
    await expect(
      placeBatch(garden.editor, [{ ...newCrop(160), seedLotId: editorsLot }])
    ).rejects.toThrow(InvalidArgumentException);
  });

  it('names the editor as author of a move', async () => {
    const crop = cropIn(bed);

    const moved = await move(garden.editor, crop, 120);

    expect(moved.userId).toBe(garden.owner.id);
    expect(moved.metadata.updatedBy).toBe(garden.editor.username);
  });

  it('announces the removals and transplants of an editor with the owner', async () => {
    const [first, second, third] = [
      cropIn(bed, 20),
      cropIn(bed, 80),
      cropIn(bed, 140)
    ];

    await remove(garden.editor, first);
    await removeBatch(garden.editor, [itemOf(second)]);
    await transplant(garden.editor, bedIn(), [itemOf(third)]);
    expect(follow).toHaveBeenCalledWith(
      expect.objectContaining({
        ownerId: garden.owner.id,
        crops: [{ id: third.id, toSeedbed: false }]
      })
    );

    const owners = announcedOwners();
    expect(publish).toHaveBeenCalledTimes(3);
    expect(new Set(owners)).toEqual(new Set([garden.owner.id]));
  });

  it('refuses crops of two owners before looking at beds and versions', async () => {
    const items = [
      { ...itemOf(cropIn(bed)), version: STALE_VERSION },
      {
        ...itemOf(cropIn(bedIn(garden.editorsOwn))),
        version: STALE_VERSION
      }
    ];

    for (const attempt of [
      moveBatch(garden.editor, items),
      removeBatch(garden.editor, items),
      transplant(garden.editor, bed, items)
    ]) {
      await expect(attempt).rejects.toMatchObject(DIFFERENT_OWNER);
    }
  });

  it('refuses crops of two beds before looking at versions', async () => {
    const items = [cropIn(bed), cropIn(bedIn())].map(({ id }) => ({
      id,
      version: STALE_VERSION
    }));

    await expect(moveBatch(garden.editor, items)).rejects.toThrow(
      InvalidArgumentException
    );
  });

  it('refuses a transplant between owners in both directions before versions', async () => {
    const editorsBed = bedIn(garden.editorsOwn);
    const taken = { id: cropIn(bed).id, version: STALE_VERSION };
    const given = { id: cropIn(editorsBed).id, version: STALE_VERSION };

    await expect(
      transplant(garden.editor, editorsBed, [taken])
    ).rejects.toMatchObject(DIFFERENT_OWNER);
    await expect(transplant(garden.editor, bed, [given])).rejects.toMatchObject(
      DIFFERENT_OWNER
    );
  });

  it('finds no target bed in an unshared location of the owner', async () => {
    const item = { id: cropIn(bed).id, version: STALE_VERSION };

    await expect(
      transplant(garden.editor, bedIn(garden.unshared), [item])
    ).rejects.toThrow(DomainNotFoundException);
  });

  it('refuses an editor an outdated version', async () => {
    const crop = cropIn(bed);
    const item = { id: crop.id, version: STALE_VERSION };

    for (const attempt of [
      move(garden.editor, crop, 120, STALE_VERSION),
      remove(garden.editor, crop, STALE_VERSION),
      removeBatch(garden.editor, [item]),
      transplant(garden.editor, bedIn(), [item])
    ]) {
      await expect(attempt).rejects.toThrow(DomainStaleVersionException);
    }
  });

  it.each<[string, () => { user: UserSessionInfo; target: Bed }]>([
    ['a stranger', () => ({ user: garden.stranger, target: bed })],
    [
      'an editor of another location',
      () => ({ user: garden.editor, target: bedIn(garden.unshared) })
    ]
  ])('finds nothing for %s', async (_case, scene) => {
    const { user, target } = scene();
    const crop = cropIn(target);

    for (const attempt of [
      place(user, newCrop(), target),
      placeBatch(user, [newCrop()], target),
      move(user, crop, 120, STALE_VERSION),
      moveBatch(user, [itemOf(crop)]),
      remove(user, crop, STALE_VERSION),
      removeBatch(user, [itemOf(crop)]),
      transplant(user, target, [itemOf(crop)])
    ]) {
      await expect(attempt).rejects.toThrow(DomainNotFoundException);
    }
  });
});
