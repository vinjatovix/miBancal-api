import { Collection } from 'mongodb';

import type { Bed } from '../../../../../../src/Contexts/Agro/Beds/domain/entities/Bed.js';
import type { CultivationLogType } from '../../../../../../src/Contexts/Agro/CultivationLogs/domain/entities/types/index.js';
import {
  CropEndReason,
  type CropStart,
  nurseryOf
} from '../../../../../../src/Contexts/Agro/PlantInstances/domain/entities/types/index.js';
import { randomPlantId } from '../../../../../../src/Contexts/Agro/Plants/domain/PlantId.js';
import {
  DomainConcurrentModificationException,
  DomainStaleVersionException
} from '../../../../../../src/Contexts/shared/domain/errors/index.js';
import type { CalendarDate } from '../../../../../../src/shared/domain/value-objects/index.js';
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

describe('RecordCropStarts with stored gardens', () => {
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
      const pause = pauseNext(entries(), 'writeCropStarts');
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
    const write = entries().writeCropStarts.bind(entries());
    const writes = jest
      .spyOn(entries(), 'writeCropStarts')
      .mockImplementationOnce(async (changes) => {
        await write(changes);
        throw transientTransactionError();
      });

    const placed = await garden.place(bed, garden.sownItems(3, DAY));

    expect(writes).toHaveBeenCalledTimes(2);
    expect(await cropSets()).toEqual([setOf(...placed)]);
  });

  it.each([
    [
      'sowing',
      (count: number) => garden.sownItems(count, DAY),
      () => garden.sowings()
    ],
    [
      'planting',
      (count: number) => garden.boughtItems(count, DAY),
      () => garden.plantings()
    ]
  ])(
    'writes one %s for 1000 crops, with the queries of one crop',
    async (_case, items, written) => {
      const cropStartLog = context.container.resolve('cropStartLog');
      const follow = cropStartLog.follow.bind(cropStartLog);
      const spies = (
        ['find', 'insertMany', 'insertOne', 'updateMany', 'updateOne'] as const
      ).map((method) => jest.spyOn(Collection.prototype, method));
      const calls = () =>
        spies.reduce((total, { mock }) => total + mock.calls.length, 0);
      const queries: number[] = [];
      jest.spyOn(cropStartLog, 'follow').mockImplementation(async (report) => {
        const before = calls();
        await follow(report);
        queries.push(calls() - before);
      });
      const otherBed = await garden.addBed();

      await garden.place(otherBed, items(1));
      await garden.place(bed, items(1000));

      expect(
        (await written())
          .map(({ namedCropIds = [] }) => namedCropIds.length)
          .toSorted((a, b) => a - b)
      ).toEqual([1, 1000]);
      const [ofOne, ofMany] = queries;
      expect(ofOne).toBeGreaterThan(0);
      expect(ofMany).toBe(ofOne);
    }
  );

  it('stores nothing when the log cannot be written', async () => {
    const before = await garden.everythingStored();
    const write = entries().writeCropStarts.bind(entries());
    jest
      .spyOn(entries(), 'writeCropStarts')
      .mockImplementation(async (changes) => {
        await write(changes);
        throw new ForcedFailure();
      });

    await expect(
      garden.place(bed, garden.sownItems(2, DAY))
    ).rejects.toBeInstanceOf(ForcedFailure);

    expect(await garden.everythingStored()).toEqual(before);
  });

  describe('of bought seedlings', () => {
    const NURSERY = 'Vivero del barrio';
    const SAVED_AGAIN = { boughtSeedling: {} } as const;
    const planted = (plantedAt: string) => ({ boughtSeedling: { plantedAt } });

    const plantOne = async (day = DAY): Promise<string> => {
      const [crop] = await garden.place(bed, garden.boughtItems(1, day));

      return crop?.id ?? '';
    };

    const plantedSets = async () =>
      (await garden.plantings()).map(({ date, namedCropIds }) => [
        date.toString(),
        namedCropIds
      ]);

    it('joins two placements at once in one entry when the refused one is repeated', async () => {
      const [first, second] = [
        garden.boughtItems(2, DAY),
        garden.boughtItems(3, DAY)
      ];
      const pause = pauseNext(entries(), 'writeCropStarts');
      const open = garden.place(bed, first);
      await pause.reached;

      await expect(garden.place(bed, second)).rejects.toBeInstanceOf(
        DomainConcurrentModificationException
      );
      pause.resume();
      await open;
      await garden.place(bed, second);

      const plantings = await garden.plantings();
      expect(plantings).toHaveLength(1);
      expect(
        plantings[0]?.namedCropIds?.toSorted((a, b) => a.localeCompare(b))
      ).toEqual(setOf(...first, ...second));
    });

    it.each([
      [
        'before its unit opens',
        () => pauseNext(context.container.resolve('unitOfWork'), 'run')
      ],
      [
        'after its version is confirmed',
        () =>
          pauseNext(
            context.container.resolve('bedRepository'),
            'raiseSowingsRevision'
          )
      ]
    ])(
      'refuses to save again a crop that another person moves to another day %s',
      async (_case, pauseIt) => {
        const id = await plantOne();
        const pause = pauseIt();
        const repeated = garden.change(id, SAVED_AGAIN);
        const refusal = expect(repeated).rejects.toBeInstanceOf(
          DomainStaleVersionException
        );
        await pause.reached;

        await garden.change(id, planted(EARLIER_DAY), garden.editor);
        pause.resume();
        await refusal;

        expect(await plantedSets()).toEqual([[EARLIER_DAY, [id]]]);
      }
    );

    it('leaves crops, beds and entries as they were when the log cannot be written', async () => {
      const id = await plantOne();
      const before = await garden.everythingStored();
      const write = entries().writeCropStarts.bind(entries());
      jest
        .spyOn(entries(), 'writeCropStarts')
        .mockImplementation(async (changes) => {
          await write(changes);
          throw new ForcedFailure();
        });

      for (const attempt of [
        () => garden.place(bed, garden.boughtItems(2, DAY)),
        () => garden.change(id, planted(EARLIER_DAY)),
        () => garden.remove([id], { reason: CropEndReason.MISTAKE })
      ]) {
        await expect(attempt()).rejects.toBeInstanceOf(ForcedFailure);
      }

      expect(await garden.everythingStored()).toEqual(before);
    });

    it('names each crop in exactly the entry that its state gives after any series of changes', async () => {
      const placed = await garden.place(bed, garden.boughtItems(7, DAY));
      const h = await plantOne('2999-01-01');
      const [a = '', b = '', c = '', d = '', e = '', f = '', g = ''] =
        placed.map(({ id }) => id);
      await expectLogToFollowTheCrops({ unnamed: [h] });

      await garden.change(a, planted(EARLIER_DAY), garden.editor);
      await garden.changeTogether([b, c], {
        boughtSeedling: { nursery: NURSERY }
      });
      await garden.change(d, { boughtSeedling: null, sownHere: true });
      await garden.remove([e], { reason: CropEndReason.MISTAKE });
      await garden.change(c, { boughtSeedling: { nursery: null } });
      await garden.change(h, planted(DAY));
      await garden.change(f, { notes: 'Two rows' });
      await expectLogToFollowTheCrops();

      await garden.change(d, planted(EARLIER_DAY));
      const unnamedDay = (await garden.plantings()).find(
        ({ date, nursery }) => date.toString() === DAY && nursery === undefined
      );
      await garden.delete({ id: unnamedDay?.id ?? '' });
      await garden.change(g, SAVED_AGAIN, garden.editor);

      expect(
        await expectLogToFollowTheCrops({
          type: 'seedlingPlanting',
          unnamed: [c, f, h]
        })
      ).toEqual(setOf(...[a, b, c, d, f, g, h].map((id) => ({ id }))));

      await garden.changeTogether([c, f, h], SAVED_AGAIN);
      await expectLogToFollowTheCrops();
    });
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

  const lineOf = (
    id: string,
    {
      type,
      bedId,
      day,
      nursery
    }: {
      type: CultivationLogType;
      bedId: string;
      day: CalendarDate;
      nursery: string | undefined;
    }
  ): string => [id, type, bedId, day.toString(), nursery].join(' ');

  const expectLogToFollowTheCrops = async ({
    type = 'sowing',
    unnamed = []
  }: {
    type?: CropStart['type'];
    unnamed?: readonly string[];
  } = {}): Promise<string[]> => {
    const told = (await garden.activeCrops()).flatMap(({ id, start }) =>
      start ? [lineOf(id, { ...start, nursery: nurseryOf(start) })] : []
    );
    const named = (await garden.starts()).flatMap(
      ({ namedCropIds = [], type, bedId, date, nursery }) =>
        namedCropIds.map((id) =>
          lineOf(id, { type, bedId, day: date, nursery })
        )
    );
    expect(named.toSorted((a, b) => a.localeCompare(b))).toEqual(
      told
        .filter((line) => !unnamed.some((id) => line.startsWith(id)))
        .toSorted((a, b) => a.localeCompare(b))
    );

    return told
      .filter((line) => line.includes(type))
      .map((line) => line.split(' ')[0] ?? '')
      .toSorted((a, b) => a.localeCompare(b));
  };
});
