import { asClass } from 'awilix';
import { up as createGreenhousesCollection } from '../../../../../../migrations/scripts/20261215120000-create-greenhouses-collection.js';
import type { Greenhouse } from '../../../../../../src/Contexts/Agro/Greenhouses/domain/entities/Greenhouse.js';
import type { GreenhouseRepository } from '../../../../../../src/Contexts/Agro/Greenhouses/domain/repositories/interfaces/GreenhouseRepository.js';
import { MongoGreenhouseRepository } from '../../../../../../src/Contexts/Agro/Greenhouses/infrastructure/persistence/MongoGreenhouseRepository.js';
import type { MongoGreenhouseDocument } from '../../../../../../src/Contexts/Agro/Greenhouses/infrastructure/persistence/types/MongoGreenhouseDocument.js';
import { randomUserId } from '../../../../../../src/Contexts/Auth/domain/UserId.js';
import { DomainStaleVersionException } from '../../../../../../src/Contexts/shared/domain/errors/index.js';
import { Metadata } from '../../../../../../src/Contexts/shared/domain/valueObject/Metadata.js';
import { toMongoId } from '../../../../../../src/Contexts/shared/infrastructure/persistence/mongo/MongoId.js';
import {
  createDbTestContext,
  type DbTestContext
} from '../../../../../shared/infrastructure/persistence/mongo/dbTestContext.js';
import { random } from '../../../../shared/fixtures/random.js';
import { GreenhouseFactory } from '../../domain/mothers/GreenhouseFactory.js';

let context: DbTestContext;
let repository: GreenhouseRepository;

const userId = randomUserId();
const locationId = random.uuid();

const owned = (day: number): Greenhouse =>
  GreenhouseFactory.placed({
    userId,
    locationId,
    metadata: Metadata.create('grower', new Date(Date.UTC(2026, 0, day)))
  });

const saved = async (greenhouse: Greenhouse): Promise<Greenhouse> => {
  await repository.create(greenhouse);
  return greenhouse;
};

const storedDocument = (id: string) =>
  context.db
    .collection<MongoGreenhouseDocument>('greenhouses')
    .findOne({ _id: toMongoId(id) });

describe('MongoGreenhouseRepository', () => {
  beforeAll(async () => {
    context = await createDbTestContext({
      greenhouseRepository: asClass(MongoGreenhouseRepository).singleton()
    });
    repository = context.container.resolve<GreenhouseRepository>(
      'greenhouseRepository'
    );
    await createGreenhousesCollection(context.db);
  });

  beforeEach(async () => {
    await context.reset();
  });

  afterAll(async () => {
    await context.close();
  });

  it('reads a greenhouse only under its own location and owner', async () => {
    const greenhouse = await saved(owned(1));

    const found = await repository.findOwnedActiveById(
      greenhouse.id,
      locationId,
      userId
    );

    expect(found?.toPrimitives()).toEqual(greenhouse.toPrimitives());
    await expect(
      repository.findOwnedActiveById(greenhouse.id, random.uuid(), userId)
    ).resolves.toBeNull();
    await expect(
      repository.findOwnedActiveById(greenhouse.id, locationId, randomUserId())
    ).resolves.toBeNull();
  });

  it('leaves deleted greenhouses out of everything but the full list', async () => {
    const deleted = await saved(
      GreenhouseFactory.deleted({ userId, locationId })
    );

    await expect(
      repository.findOwnedActiveById(deleted.id, locationId, userId)
    ).resolves.toBeNull();
    await expect(
      repository.findActiveByLocation(locationId, userId)
    ).resolves.toEqual([]);
    await expect(repository.findAllOwnedBy(userId)).resolves.toHaveLength(1);
    await expect(
      repository.findExistingIds([deleted.id, random.uuid()])
    ).resolves.toEqual([deleted.id]);
  });

  it('lists oldest first on the canvas and newest first in pages', async () => {
    const older = await saved(owned(1));
    const newer = await saved(owned(2));

    const canvas = await repository.findActiveByLocation(locationId, userId);
    const page = await repository.findActiveByLocationPaginated(
      locationId,
      userId,
      { pagination: { page: 1, limit: 1 } }
    );

    expect(canvas.map(({ id }) => id)).toEqual([older.id, newer.id]);
    expect(page.data.map(({ id }) => id)).toEqual([newer.id]);
    expect(page.pagination.totalItems).toBe(2);
  });

  it('refuses a diff over a version that moved on', async () => {
    const greenhouse = await saved(owned(1));
    const before = greenhouse.toPrimitives();
    greenhouse.rename('South', 'grower', new Date());
    await repository.updateWithDiff(before, greenhouse.toPrimitives());

    await expect(
      repository.updateWithDiff(before, greenhouse.toPrimitives())
    ).rejects.toThrow(DomainStaleVersionException);
  });

  it('writes placements and removes both fields of an unplaced one', async () => {
    const moved = await saved(owned(1));
    const removed = await saved(owned(2));
    moved.place({ x: 700, y: 0 }, 90, 'grower', new Date());
    removed.unplace('grower', new Date());

    await repository.updateCanvasStates([moved, removed]);

    await expect(storedDocument(moved.id)).resolves.toMatchObject({
      position: { x: 700, y: 0 },
      rotation: 90,
      version: 1
    });
    const unplaced = await storedDocument(removed.id);
    expect(unplaced).not.toHaveProperty('position');
    expect(unplaced).not.toHaveProperty('rotation');
  });

  it('names the greenhouse that changed since it was read', async () => {
    const current = await saved(owned(1));
    const stale = await saved(owned(2));
    await context.db
      .collection<MongoGreenhouseDocument>('greenhouses')
      .updateOne({ _id: toMongoId(stale.id) }, { $inc: { version: 1 } });

    await expect(
      repository.updateCanvasStates([current, stale])
    ).rejects.toMatchObject({
      errors: {
        conflictType: 'concurrentModification',
        greenhouseId: stale.id
      }
    });
  });
});
