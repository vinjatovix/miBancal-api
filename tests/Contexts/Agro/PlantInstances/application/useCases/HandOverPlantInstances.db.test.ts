import { asClass } from 'awilix';

import type { Bed } from '../../../../../../src/Contexts/Agro/Beds/domain/entities/Bed.js';
import {
  HandOverPlantInstances,
  RemovePlantInstance,
  TransplantPlantInstances,
  UpdatePlantInstance
} from '../../../../../../src/Contexts/Agro/PlantInstances/application/useCases/index.js';
import type { PlantInstance } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/entities/PlantInstance.js';
import {
  CropEndReason,
  CropGrowthStatus
} from '../../../../../../src/Contexts/Agro/PlantInstances/domain/entities/types/index.js';
import {
  DomainConflictException,
  DomainNotFoundException,
  DomainStaleVersionException
} from '../../../../../../src/Contexts/shared/domain/errors/index.js';
import {
  createDbTestContext,
  type DbTestContext
} from '../../../../../shared/infrastructure/persistence/mongo/dbTestContext.js';
import {
  ForcedFailure,
  handoverComponents,
  StoredHandoverGarden
} from '../../../LocationSharing/fixtures/StoredHandoverGarden.js';

const DAY = '2026-05-10';

const acceptedAmong = (
  outcomes: readonly PromiseSettledResult<unknown>[]
): number => outcomes.filter(({ status }) => status === 'fulfilled').length;

describe('a stored handover of crops', () => {
  let context: DbTestContext;
  let garden: StoredHandoverGarden;
  let origin: Bed;
  let target: Bed;
  let crop: PlantInstance;

  beforeAll(async () => {
    context = await createDbTestContext({
      ...handoverComponents(),
      handOverPlantInstances: asClass(HandOverPlantInstances),
      transplantPlantInstances: asClass(TransplantPlantInstances),
      updatePlantInstance: asClass(UpdatePlantInstance),
      removePlantInstance: asClass(RemovePlantInstance)
    });
  });

  beforeEach(async () => {
    await context.reset();
    garden = await StoredHandoverGarden.in(context);
    origin = await garden.addBed(garden.origin);
    target = await garden.addBed(garden.destination);
    crop = await garden.addCrop(origin, {
      growthStatus: CropGrowthStatus.GROWING
    });
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  afterAll(async () => {
    await context.close();
  });

  const handOver = (): Promise<PlantInstance[]> =>
    context.container.resolve('handOverPlantInstances').execute(
      {
        handedOverAt: DAY,
        items: [{ id: crop.id, version: crop.version, bedId: target.id }]
      },
      garden.giver
    );

  const storedCrop = async (id: string): Promise<PlantInstance | null> =>
    context.container.resolve('plantInstanceRepository').findOfAnyOwnerById(id);

  it('stores the arrived crop as it was answered, and closes the old one', async () => {
    const [arrived] = await handOver();

    expect((await storedCrop(arrived!.id))?.toPrimitives()).toEqual(
      arrived?.toPrimitives()
    );
    expect((await storedCrop(crop.id))?.toPrimitives()).toMatchObject({
      endReason: CropEndReason.HANDED_OVER,
      endedAt: DAY,
      version: crop.version + 1
    });
  });

  it.each(['handoverLog', 'eventBus'] as const)(
    'stores nothing in either account when the %s fails',
    async (name) => {
      const before = await garden.everythingStored();
      if (name === 'handoverLog') {
        const log = context.container.resolve(name);
        const record = log.record.bind(log);
        jest.spyOn(log, 'record').mockImplementation(async (handover) => {
          await record(handover);
          throw new ForcedFailure();
        });
      } else {
        jest
          .spyOn(context.container.resolve(name), 'publish')
          .mockRejectedValue(new ForcedFailure());
      }

      await expect(handOver()).rejects.toBeInstanceOf(ForcedFailure);

      expect(await garden.everythingStored()).toEqual(before);
    }
  );

  it('happens once when the same request comes twice at the same time', async () => {
    const outcomes = await Promise.allSettled([handOver(), handOver()]);

    expect(acceptedAmong(outcomes)).toBe(1);
    expect(await garden.activeCropsOf(garden.giver)).toEqual([]);
    expect(await garden.activeCropsOf(garden.receiver)).toHaveLength(1);
    expect(
      await context.db.collection('cultivation_log_entries').countDocuments()
    ).toBe(2);
  });

  describe('together with another change of the crop', () => {
    const changedBed = (): object => ({
      name: DomainConflictException.name,
      errors: { conflictType: 'concurrentModification', bedId: origin.id }
    });
    const staleCrop = (): object => ({
      name: DomainStaleVersionException.name
    });

    const changes: ReadonlyArray<
      [string, () => Promise<unknown>, () => object, string[]]
    > = [
      [
        'a transplant',
        async (): Promise<unknown> => {
          const elsewhere = await garden.addBed(garden.origin);
          return context.container.resolve('transplantPlantInstances').execute(
            {
              transplantedAt: DAY,
              items: [
                { id: crop.id, version: crop.version, bedId: elsewhere.id }
              ]
            },
            garden.giver
          );
        },
        changedBed,
        ['transplant']
      ],
      [
        'an edit',
        (): Promise<unknown> =>
          context.container
            .resolve('updatePlantInstance')
            .execute({ id: crop.id, notes: 'Leggy' }, garden.giver, [
              crop.version
            ]),
        staleCrop,
        []
      ],
      [
        'a removal',
        (): Promise<unknown> =>
          context.container
            .resolve('removePlantInstance')
            .execute(crop.id, garden.giver, [crop.version], {
              reason: CropEndReason.DEAD
            }),
        changedBed,
        []
      ]
    ];

    it.each(changes)(
      'accepts only one when %s runs at the same time',
      async (_label, change) => {
        const outcomes = await Promise.allSettled([handOver(), change()]);

        expect(acceptedAmong(outcomes)).toBe(1);
        expect(await garden.activeCropsOf(garden.receiver)).toHaveLength(
          outcomes[0].status === 'fulfilled' ? 1 : 0
        );
      }
    );

    it.each(changes)(
      'keeps %s that was saved after the checks',
      async (_label, change, refusal, loggedTypes) => {
        garden.afterTheChecks(change);

        await expect(handOver()).rejects.toMatchObject(refusal());

        expect((await storedCrop(crop.id))?.version).toBe(crop.version + 1);
        expect(await garden.activeCropsOf(garden.receiver)).toEqual([]);
        const entries = await context.db
          .collection('cultivation_log_entries')
          .find()
          .toArray();
        expect(entries.map(({ type }) => type as string)).toEqual(loggedTypes);
      }
    );
  });

  it('is not found when the access ends after the checks', async () => {
    const before = await garden.everythingStored();
    garden.afterTheChecks(() => garden.endAccess());

    await expect(handOver()).rejects.toBeInstanceOf(DomainNotFoundException);

    expect(await garden.everythingStored()).toEqual(before);
  });

  it('is a concurrent change when the bed of destination changes after the checks', async () => {
    garden.afterTheChecks(() =>
      context.container
        .resolve('bedRepository')
        .conditionalIncrementVersion(target.id, target.version)
    );

    await expect(handOver()).rejects.toMatchObject({
      name: DomainConflictException.name,
      errors: { conflictType: 'concurrentModification', bedId: target.id }
    });

    expect((await storedCrop(crop.id))?.toPrimitives()).toEqual(
      crop.toPrimitives()
    );
    expect(await garden.activeCropsOf(garden.receiver)).toEqual([]);
  });
});
