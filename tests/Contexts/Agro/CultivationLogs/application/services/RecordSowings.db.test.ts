import { Collection } from 'mongodb';

import type { Bed } from '../../../../../../src/Contexts/Agro/Beds/domain/entities/Bed.js';
import { CropEndReason } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/entities/types/index.js';
import { randomPlantId } from '../../../../../../src/Contexts/Agro/Plants/domain/PlantId.js';
import { DomainConcurrentModificationException } from '../../../../../../src/Contexts/shared/domain/errors/index.js';
import {
  createDbTestContext,
  type DbTestContext
} from '../../../../../shared/infrastructure/persistence/mongo/dbTestContext.js';
import { transientTransactionError } from '../../../../../shared/infrastructure/persistence/mongo/mongoDriverErrors.js';
import { ForcedFailure } from '../../../LocationSharing/fixtures/StoredHandoverGarden.js';
import {
  pauseNext,
  sowingComponents,
  StoredSowingGarden
} from '../../fixtures/StoredSowingGarden.js';

const DAY = '2026-06-10';
const EARLIER_DAY = '2026-06-08';
const CONFIRMED = { sownHere: true } as const;

describe('RecordSowings with stored gardens', () => {
  let context: DbTestContext;
  let garden: StoredSowingGarden;
  let bed: Bed;

  beforeAll(async () => {
    context = await createDbTestContext(sowingComponents());
  });

  beforeEach(async () => {
    await context.reset();
    garden = await StoredSowingGarden.in(context);
    bed = await garden.addBed();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  afterAll(async () => {
    await context.close();
  });

  const entries = () =>
    context.container.resolve('cultivationLogEntryRepository');

  const cropSets = async (): Promise<string[][]> =>
    (await garden.sowings()).map(({ namedCropIds = [] }) =>
      namedCropIds.toSorted((one, other) => one.localeCompare(other))
    );

  const setOf = (...crops: { id: string }[]): string[] =>
    crops
      .map(({ id }) => id)
      .toSorted((one, other) => one.localeCompare(other));

  describe('two confirmations at once', () => {
    it('refuses the second one while the first is open, and joins both once it is repeated', async () => {
      const [one, other] = [
        await garden.addCrop(bed),
        await garden.addCrop(bed)
      ];
      const pause = pauseNext(entries(), 'writeSowings');
      const first = garden.change(one.id, CONFIRMED);
      await pause.reached;

      await expect(garden.change(other.id, CONFIRMED)).rejects.toBeInstanceOf(
        DomainConcurrentModificationException
      );
      pause.resume();
      await first;
      expect(await cropSets()).toEqual([setOf(one)]);
      expect(
        (await garden.activeCrops()).map(({ id, sownHere }) => [id, sownHere])
      ).toEqual(
        expect.arrayContaining([
          [one.id, true],
          [other.id, undefined]
        ])
      );

      await garden.change(other.id, CONFIRMED);

      expect(await cropSets()).toEqual([setOf(one, other)]);
    });

    it('computes the joins again when another one commits after it began', async () => {
      const [one, other] = [
        await garden.addCrop(bed),
        await garden.addCrop(bed)
      ];
      const pause = pauseNext(
        context.container.resolve('bedRepository'),
        'raiseSowingsRevision'
      );
      const first = garden.change(one.id, CONFIRMED);
      await pause.reached;

      await garden.change(other.id, CONFIRMED);
      pause.resume();
      await first;

      expect(await cropSets()).toEqual([setOf(one, other)]);
    });
  });

  it('writes no entry twice when the transaction is retried after the write', async () => {
    const write = entries().writeSowings.bind(entries());
    const writes = jest
      .spyOn(entries(), 'writeSowings')
      .mockImplementationOnce(async (changes) => {
        await write(changes);
        throw transientTransactionError();
      });

    const placed = await garden.place(bed, garden.sownItems(3, DAY));

    expect(writes).toHaveBeenCalledTimes(2);
    expect(await cropSets()).toEqual([setOf(...placed)]);
  });

  it('writes one entry for 1000 crops, with the queries of one crop', async () => {
    const sowingLog = context.container.resolve('sowingLog');
    const follow = sowingLog.follow.bind(sowingLog);
    const spies = (
      ['find', 'insertMany', 'insertOne', 'updateMany', 'updateOne'] as const
    ).map((method) => jest.spyOn(Collection.prototype, method));
    const calls = () =>
      spies.reduce((total, { mock }) => total + mock.calls.length, 0);
    const queries: number[] = [];
    jest.spyOn(sowingLog, 'follow').mockImplementation(async (report) => {
      const before = calls();
      await follow(report);
      queries.push(calls() - before);
    });
    const otherBed = await garden.addBed();

    await garden.place(otherBed, garden.sownItems(1, DAY));
    await garden.place(bed, garden.sownItems(1000, DAY));

    expect(
      (await cropSets()).map(({ length }) => length).toSorted((a, b) => a - b)
    ).toEqual([1, 1000]);
    const [ofOne, ofMany] = queries;
    expect(ofOne).toBeGreaterThan(0);
    expect(ofMany).toBe(ofOne);
  });

  it('stores nothing when the log cannot be written', async () => {
    const before = await garden.everythingStored();
    const write = entries().writeSowings.bind(entries());
    jest
      .spyOn(entries(), 'writeSowings')
      .mockImplementation(async (changes) => {
        await write(changes);
        throw new ForcedFailure();
      });

    await expect(
      garden.place(bed, garden.sownItems(2, DAY))
    ).rejects.toBeInstanceOf(ForcedFailure);

    expect(await garden.everythingStored()).toEqual(before);
  });

  it('names each confirmed crop in one sowing of its bed and day after any series of changes', async () => {
    const tray = await garden.addBed();
    const placed = (await garden.place(bed, garden.sownItems(8, DAY))).map(
      ({ id }) => id
    );
    const [a = '', b = '', c = '', d = '', e = '', f = ''] = placed;
    const late = await garden.addCrop(tray);
    const never = await garden.addCrop(bed, { plantId: randomPlantId() });

    await garden.change(a, { sownAt: EARLIER_DAY });
    await garden.changeTogether([b, c], { sownAt: EARLIER_DAY });
    await garden.change(d, { sownHere: false });
    await garden.change(e, { boughtSeedling: { plantedAt: '2026-06-20' } });
    await garden.remove([f], { reason: CropEndReason.MISTAKE });
    await garden.change(late.id, CONFIRMED, garden.editor);
    await garden.change(c, { sownAt: DAY });
    await garden.change(d, CONFIRMED, garden.editor);
    await expectLogToFollowTheCrops();

    const ofEarlierDay = (await garden.sowings()).find(
      ({ date }) => date.toString() === EARLIER_DAY
    );
    await garden.delete({ id: ofEarlierDay?.id ?? '' });
    await garden.change(a, CONFIRMED);

    const confirmed = await expectLogToFollowTheCrops();
    expect(confirmed).toEqual(
      setOf(...[a, c, d, late.id, ...placed.slice(6)].map((id) => ({ id })))
    );
    expect(confirmed).not.toContain(never.id);
  });

  const expectLogToFollowTheCrops = async (): Promise<string[]> => {
    const confirmed = (await garden.activeCrops()).flatMap(({ id, sowing }) =>
      sowing ? [`${id} ${sowing.bedId} ${sowing.sownAt.toString()}`] : []
    );
    const named = (await garden.sowings()).flatMap(
      ({ namedCropIds = [], bedId, date }) =>
        namedCropIds.map((id) => `${id} ${bedId} ${date.toString()}`)
    );
    expect(named.toSorted((a, b) => a.localeCompare(b))).toEqual(
      confirmed.toSorted((a, b) => a.localeCompare(b))
    );

    return confirmed
      .map((line) => line.split(' ')[0] ?? '')
      .toSorted((a, b) => a.localeCompare(b));
  };
});
