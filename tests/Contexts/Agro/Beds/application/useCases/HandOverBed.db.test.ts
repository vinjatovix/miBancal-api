import { asClass } from 'awilix';

import type { BedWithCrops } from '../../../../../../src/Contexts/Agro/Beds/application/useCases/attachCrops.js';
import { HandOverBed } from '../../../../../../src/Contexts/Agro/Beds/application/useCases/HandOverBed.js';
import type { Bed } from '../../../../../../src/Contexts/Agro/Beds/domain/entities/Bed.js';
import { bedDomainMapper } from '../../../../../../src/Contexts/Agro/Beds/mappers/bedDomainMapper.js';
import {
  PlacePlantInstance,
  UpdatePlantInstance
} from '../../../../../../src/Contexts/Agro/PlantInstances/application/useCases/index.js';
import type { PlantInstance } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/entities/PlantInstance.js';
import { CropGrowthStatus } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/entities/types/index.js';
import type { PlantRepository } from '../../../../../../src/Contexts/Agro/Plants/domain/repositories/interfaces/PlantRepository.js';
import {
  DomainNotFoundException,
  DomainStaleVersionException
} from '../../../../../../src/Contexts/shared/domain/errors/index.js';
import {
  createDbTestContext,
  type DbTestContext
} from '../../../../../shared/infrastructure/persistence/mongo/dbTestContext.js';
import { random } from '../../../../shared/fixtures/random.js';
import {
  ForcedFailure,
  handoverComponents,
  StoredHandoverGarden
} from '../../../LocationSharing/fixtures/StoredHandoverGarden.js';
import { PlantFactory } from '../../../Plants/domain/mothers/PlantFactory.js';

const DAY = '2026-05-10';

describe('a stored handover of a container', () => {
  let context: DbTestContext;
  let garden: StoredHandoverGarden;
  let pot: Bed;
  let crop: PlantInstance;

  beforeAll(async () => {
    context = await createDbTestContext({
      ...handoverComponents(),
      handOverBed: asClass(HandOverBed),
      placePlantInstance: asClass(PlacePlantInstance),
      updatePlantInstance: asClass(UpdatePlantInstance)
    });
  });

  beforeEach(async () => {
    await context.reset();
    garden = await StoredHandoverGarden.in(context);
    pot = await garden.addBed(garden.origin, { bedType: 'container' });
    crop = await garden.addCrop(pot, {
      growthStatus: CropGrowthStatus.GROWING
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  afterAll(async () => {
    await context.close();
  });

  const handOver = (): Promise<BedWithCrops> =>
    context.container
      .resolve('handOverBed')
      .execute(
        { id: pot.id, locationId: garden.destination.id, handedOverAt: DAY },
        garden.giver,
        [pot.version]
      );

  const bedsOf = ({ id }: { id: string }): Promise<Bed[]> =>
    context.container.resolve('bedRepository').findAllOwnedBy(id);

  const expectNothingPassed = async (): Promise<void> => {
    expect(await bedsOf(garden.receiver)).toEqual([]);
    expect(await garden.activeCropsOf(garden.receiver)).toEqual([]);
    expect(
      (await garden.activeCropsOf(garden.giver)).map(({ id }) => id)
    ).toContain(crop.id);
    for (const collection of ['cultivation_log_entries', 'outbox']) {
      expect(await context.db.collection(collection).countDocuments()).toBe(0);
    }
  };

  it('stores the new bed as it was answered, with its crops', async () => {
    const { bed, cropIds } = await handOver();

    const [stored, ...others] = await bedsOf(garden.receiver);
    expect(others).toEqual([]);
    expect(bedDomainMapper.toPrimitives(stored!)).toEqual(
      bedDomainMapper.toPrimitives(bed)
    );
    expect(
      (await garden.activeCropsOf(garden.receiver)).map(({ id, bedId }) => [
        id,
        bedId
      ])
    ).toEqual(cropIds.map((id) => [id, bed.id]));
    expect(await garden.activeCropsOf(garden.giver)).toEqual([]);
  });

  it.each(['handoverLog', 'eventBus'] as const)(
    'stores nothing in either account when the %s fails',
    async (name) => {
      const before = await garden.everythingStored();
      const part =
        context.container.resolve<
          Record<string, (...args: unknown[]) => unknown>
        >(name);
      vi.spyOn(
        part,
        name === 'handoverLog' ? 'record' : 'publish'
      ).mockRejectedValue(new ForcedFailure());

      await expect(handOver()).rejects.toBeInstanceOf(ForcedFailure);

      expect(await garden.everythingStored()).toEqual(before);
    }
  );

  it('gives one new bed when the same request comes twice at the same time', async () => {
    const outcomes = await Promise.allSettled([handOver(), handOver()]);

    expect(
      outcomes.filter(({ status }) => status === 'fulfilled')
    ).toHaveLength(1);
    expect(await bedsOf(garden.receiver)).toHaveLength(1);
    expect(await garden.activeCropsOf(garden.receiver)).toHaveLength(1);
  });

  it('does not lose a crop placed in the container after the checks', async () => {
    const plant = PlantFactory.withMinSpacing(10);
    await context.container
      .resolve<PlantRepository>('plantRepository')
      .save(plant);
    garden.afterTheChecks(() =>
      context.container.resolve('placePlantInstance').execute(
        {
          id: random.uuid(),
          bedId: pot.id,
          plantId: plant.id,
          sownAt: DAY
        },
        garden.giver
      )
    );

    await expect(handOver()).rejects.toMatchObject({
      errors: { conflictType: 'concurrentModification', bedId: pot.id }
    });

    await expectNothingPassed();
    expect(await garden.activeCropsOf(garden.giver)).toHaveLength(2);
  });

  it('is a stale version when a crop is edited after the checks', async () => {
    garden.afterTheChecks(() =>
      context.container
        .resolve('updatePlantInstance')
        .execute({ id: crop.id, notes: 'Leggy' }, garden.giver, [crop.version])
    );

    await expect(handOver()).rejects.toBeInstanceOf(
      DomainStaleVersionException
    );

    await expectNothingPassed();
  });

  it('is a concurrent change when the garden of destination changes after the checks', async () => {
    garden.afterTheChecks(() =>
      context.container
        .resolve('locationRepository')
        .conditionalIncrementVersion(
          garden.destination.id,
          garden.destination.version
        )
    );

    await expect(handOver()).rejects.toMatchObject({
      errors: {
        conflictType: 'concurrentModification',
        locationId: garden.destination.id
      }
    });

    await expectNothingPassed();
  });

  it.each([
    ['the access ends', (): Promise<unknown> => garden.endAccess()],
    [
      'the garden of destination is deleted',
      (): Promise<unknown> => garden.deleteDestination()
    ]
  ])('is not found when %s after the checks', async (_label, change) => {
    garden.afterTheChecks(change);

    await expect(handOver()).rejects.toBeInstanceOf(DomainNotFoundException);

    await expectNothingPassed();
  });
});
