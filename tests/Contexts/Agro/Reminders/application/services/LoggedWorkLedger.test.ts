import { randomBedId } from '../../../../../../src/Contexts/Agro/Beds/domain/BedId.js';
import type { CultivationLogEntry } from '../../../../../../src/Contexts/Agro/CultivationLogs/domain/entities/CultivationLogEntry.js';
import {
  type PlantInstanceId,
  randomPlantInstanceId
} from '../../../../../../src/Contexts/Agro/PlantInstances/domain/PlantInstanceId.js';
import { randomPlantId } from '../../../../../../src/Contexts/Agro/Plants/domain/PlantId.js';
import { LoggedWorkLedger } from '../../../../../../src/Contexts/Agro/Reminders/application/services/LoggedWorkLedger.js';
import type { WorkPlace } from '../../../../../../src/Contexts/Agro/Reminders/domain/LoggedAction.js';
import {
  DomainConcurrentModificationException,
  DomainServiceUnavailableException
} from '../../../../../../src/Contexts/shared/domain/errors/index.js';
import { EventAlreadyClaimedException } from '../../../../../../src/Contexts/shared/domain/events/index.js';
import { CalendarDate } from '../../../../../../src/shared/domain/value-objects/CalendarDate.js';
import { ProcessedEventsRepositoryFake } from '../../../../shared/__mocks__/ProcessedEventsRepositoryFake.js';
import {
  CultivationLogEntryMother,
  type EntryOverrides
} from '../../../CultivationLogs/domain/mothers/CultivationLogEntryMother.js';
import { ReminderMother } from '../../domain/mothers/ReminderMother.js';

const { ANOMALY_SLUG, DEFAULT_DAY } = CultivationLogEntryMother;
const REACTION = 'work-logged-reminder-update';
const DAY = CalendarDate.parse(DEFAULT_DAY, 'date');
const NOW = new Date('2026-12-24T18:20:00.000Z');
const NEXT_DAY = DAY.addDays(1);

describe('LoggedWorkLedger', () => {
  let processedEventsRepository: ProcessedEventsRepositoryFake;
  let ledger: LoggedWorkLedger;

  beforeEach(() => {
    processedEventsRepository = new ProcessedEventsRepositoryFake();
    ledger = new LoggedWorkLedger({
      processedEventsRepository,
      clock: () => NOW
    });
  });

  describe('the work of a day', () => {
    const bedId = randomBedId();
    const plantId = randomPlantId();
    const plantInstanceId = randomPlantInstanceId();
    const bed: WorkPlace = { scope: 'bed', bedId };
    const bedSpecies: WorkPlace = { scope: 'bed', bedId, plantId };
    const anySpecies: WorkPlace = { scope: 'anySpeciesOfBed', bedId };
    const crop: WorkPlace = { scope: 'instance', plantInstanceId };
    const pruning = ReminderMother.ofType('pruning');

    const prunedAt = {
      bed: CultivationLogEntryMother.of(
        { type: 'pruning', scope: 'bed' },
        { bedId },
        'minimum'
      ),
      'one species of a bed': CultivationLogEntryMother.of(
        { type: 'pruning', scope: 'bed' },
        { bedId, plantId }
      ),
      crop: CultivationLogEntryMother.forCrop({ bedId, plantInstanceId })
    };

    it.each([
      ['bed', [true, false, false, false]],
      ['one species of a bed', [false, true, true, false]],
      ['crop', [false, false, false, true]]
    ] as const)(
      'is remembered for the %s where it was done and for no other place',
      async (place, expected) => {
        await ledger.noteDay(prunedAt[place]);

        const remembered = [];
        for (const asked of [bed, bedSpecies, anySpecies, crop]) {
          remembered.push(
            await ledger.hasSameDayWorkFor(pruning, [asked], DAY)
          );
        }

        expect(remembered).toEqual(expected);
      }
    );

    it('is found when any of the places asked for had it', async () => {
      await ledger.noteDay(prunedAt.crop);

      expect(
        await ledger.hasSameDayWorkFor(pruning, [bed, bedSpecies, crop], DAY)
      ).toBe(true);
      expect(await ledger.hasSameDayWorkFor(pruning, [], DAY)).toBe(false);
    });

    it('says nothing about another day or another type of work', async () => {
      await ledger.noteDay(prunedAt.bed);

      expect(await ledger.hasSameDayWorkFor(pruning, [bed], NEXT_DAY)).toBe(
        false
      );
      expect(
        await ledger.hasSameDayWorkFor(
          ReminderMother.ofType('watering'),
          [bed],
          DAY
        )
      ).toBe(false);
    });

    it.each([
      ['the same anomaly', 'full', ANOMALY_SLUG, true],
      ['another anomaly', 'full', 'powdery-mildew', false],
      [
        'an anomaly the treatment does not name',
        'minimum',
        ANOMALY_SLUG,
        false
      ],
      ['no anomaly', 'full', undefined, true],
      ['no anomaly, as the treatment', 'minimum', undefined, true]
    ] as const)(
      'answers for a treatment reminder that names %s',
      async (_case, level, anomalySlug, expected) => {
        await ledger.noteDay(
          CultivationLogEntryMother.of(
            { type: 'treatment', scope: 'bed' },
            { bedId },
            level
          )
        );
        const reminder = ReminderMother.ofType('treatment', {
          ...(anomalySlug !== undefined && { anomalySlug })
        });

        expect(await ledger.hasSameDayWorkFor(reminder, [bed], DAY)).toBe(
          expected
        );
      }
    );

    it('is stored as claims that hold only ids, the type, the day and the anomaly', async () => {
      await ledger.noteDay(
        CultivationLogEntryMother.of(
          { type: 'treatment', scope: 'bed' },
          { bedId }
        )
      );

      expect(processedEventsRepository.claimed()).toEqual([
        `${REACTION}#treatment@${DEFAULT_DAY}@bed:${bedId}@any`,
        `${REACTION}#treatment@${DEFAULT_DAY}@bed:${bedId}@${ANOMALY_SLUG}`
      ]);
    });

    it('is stored once for its species and once for the bed when it names a species', async () => {
      await ledger.noteDay(prunedAt['one species of a bed']);

      expect(processedEventsRepository.claimed()).toEqual([
        `${REACTION}#pruning@${DEFAULT_DAY}@bed:${bedId}:${plantId}@any`,
        `${REACTION}#pruning@${DEFAULT_DAY}@bed:${bedId}:any@any`
      ]);
    });

    describe('on a set of crops', () => {
      const [cropA, cropB, cropC] = [
        randomPlantInstanceId(),
        randomPlantInstanceId(),
        randomPlantInstanceId()
      ] as const;
      const RECORDED_AT = CultivationLogEntryMother.RECORDED_AT;
      const treatment = (anomalySlug?: string) =>
        ReminderMother.ofType('treatment', {
          ...(anomalySlug !== undefined && { anomalySlug })
        });
      const treated = (
        plantInstanceIds: string[],
        overrides: EntryOverrides = {}
      ): CultivationLogEntry =>
        CultivationLogEntryMother.of(
          { type: 'treatment', scope: 'crops' },
          { bedId, plantInstanceIds, ...overrides }
        );
      const serves = (
        crops: PlantInstanceId[],
        anomalySlug?: string
      ): Promise<boolean> =>
        ledger.hasSameDayWorkFor(
          treatment(anomalySlug),
          [{ scope: 'crops', plantInstanceIds: crops }],
          DAY
        );

      it('is stored once per crop and anomaly with the entry, and names no person', async () => {
        const entry = treated([cropA, cropB]);

        await ledger.noteDay(entry);

        const keyOf = (crop: string, anomaly: string): string =>
          `${REACTION}#treatment@${DEFAULT_DAY}@crops:${crop}@${anomaly}@${entry.id}@${RECORDED_AT.toISOString()}`;
        expect(new Set(processedEventsRepository.claimed())).toEqual(
          new Set([
            keyOf(cropA, 'any'),
            keyOf(cropB, 'any'),
            keyOf(cropA, ANOMALY_SLUG),
            keyOf(cropB, ANOMALY_SLUG)
          ])
        );
        for (const claim of processedEventsRepository.claimed()) {
          expect(claim).not.toContain(entry.userId);
          expect(claim).not.toContain(CultivationLogEntryMother.AUTHOR);
        }
      });

      it('of one is stored as work on that crop', async () => {
        await ledger.noteDay(
          CultivationLogEntryMother.forCrops({
            bedId,
            plantInstanceIds: [cropA]
          })
        );

        expect(processedEventsRepository.claimed()).toEqual([
          `${REACTION}#watering@${DEFAULT_DAY}@crop:${cropA}@any`
        ]);
      });

      it('still finds a claim of one crop written before sets existed', async () => {
        await processedEventsRepository.claim(
          REACTION,
          `watering@${DEFAULT_DAY}@crop:${cropA}@any`
        );

        expect(
          await ledger.hasSameDayWorkFor(
            ReminderMother.ofType('watering'),
            [
              { scope: 'instance', plantInstanceId: cropA },
              { scope: 'crops', plantInstanceIds: [cropA] }
            ],
            DAY
          )
        ).toBe(true);
      });

      it('serves any of the crops that it reached, and no other', async () => {
        await ledger.noteDay(treated([cropA, cropB, cropC]));

        expect(await serves([cropA, cropB])).toBe(true);
        expect(await serves([cropC])).toBe(true);
        expect(await serves([cropA, randomPlantInstanceId()])).toBe(false);
        expect(await serves([randomPlantInstanceId()])).toBe(false);
      });

      it('does not serve a set with one crop more than it reached, in any order', async () => {
        await ledger.noteDay(treated([cropA, cropB]));

        for (const crops of [
          [cropA, cropB, cropC],
          [cropA, cropC, cropB],
          [cropC, cropA, cropB]
        ]) {
          expect(await serves(crops)).toBe(false);
        }
      });

      it('is found among several entries that share a crop', async () => {
        await ledger.noteDay(treated([cropA, cropB]));
        await ledger.noteDay(treated([cropA, cropC]));

        expect(await serves([cropA, cropB])).toBe(true);
        expect(await serves([cropA, cropC])).toBe(true);
      });

      it('says nothing about its bed nor about another day', async () => {
        await ledger.noteDay(treated([cropA, cropB]));

        expect(
          await ledger.hasSameDayWorkFor(treatment(), [bed, anySpecies], DAY)
        ).toBe(false);
        expect(
          await ledger.hasSameDayWorkFor(
            treatment(),
            [{ scope: 'crops', plantInstanceIds: [cropA, cropB] }],
            NEXT_DAY
          )
        ).toBe(false);
      });

      it('is never added up from several entries', async () => {
        await ledger.noteDay(treated([cropA]));
        await ledger.noteDay(treated([cropB]));
        await ledger.noteDay(treated([cropA, cropC]));
        await ledger.noteDay(treated([cropB, cropC]));

        expect(await serves([cropA, cropB])).toBe(false);
      });

      it('takes an entry recorded again with the same id for another one', async () => {
        const first = treated([cropA, cropC]);
        await ledger.noteDay(first);
        await ledger.noteDay(
          treated([cropB, cropC], {
            id: first.id,
            recordedAt: new Date(RECORDED_AT.getTime() + 1)
          })
        );

        expect(await serves([cropA, cropB])).toBe(false);
        expect(await serves([cropA, cropC])).toBe(true);
        expect(await serves([cropB, cropC])).toBe(true);
      });

      it.each([
        [undefined, true],
        [ANOMALY_SLUG, true],
        ['powdery-mildew', false],
        [ANOMALY_SLUG.slice(0, -1), false]
      ])(
        'answers for a treatment reminder that names the anomaly %s: %s',
        async (anomalySlug, expected) => {
          await ledger.noteDay(treated([cropA, cropB]));

          expect(await serves([cropA, cropB], anomalySlug)).toBe(expected);
        }
      );

      it('can be noted twice', async () => {
        const entry = treated([cropA, cropB]);

        await ledger.noteDay(entry);
        await ledger.noteDay(entry);

        expect(await processedEventsRepository.count()).toBe(4);
      });

      it('asks for a retry when another reaction claims it first', async () => {
        jest
          .spyOn(processedEventsRepository, 'claimAll')
          .mockRejectedValue(new EventAlreadyClaimedException(REACTION, 'key'));

        await expect(
          ledger.noteDay(treated([cropA, cropB]))
        ).rejects.toBeInstanceOf(DomainConcurrentModificationException);
      });
    });

    it('can be noted twice', async () => {
      await ledger.noteDay(prunedAt.bed);
      await ledger.noteDay(prunedAt.bed);

      expect(await processedEventsRepository.count()).toBe(1);
    });

    it('asks for a retry when another reaction claims it first', async () => {
      jest
        .spyOn(processedEventsRepository, 'claim')
        .mockRejectedValue(new EventAlreadyClaimedException(REACTION, 'key'));

      await expect(ledger.noteDay(prunedAt.bed)).rejects.toBeInstanceOf(
        DomainConcurrentModificationException
      );
    });

    it('lets any other failure through unchanged', async () => {
      const failure = new DomainServiceUnavailableException('No storage');
      jest.spyOn(processedEventsRepository, 'claim').mockRejectedValue(failure);

      await expect(ledger.noteDay(prunedAt.bed)).rejects.toBe(failure);
    });
  });

  describe('the entries the system reacted to', () => {
    const FOURTEEN_DAYS = 14 * 24 * 60 * 60;
    const entry = CultivationLogEntryMother.forBed();

    const ledgerKeeping = (
      ttlSeconds?: number,
      now: Date = NOW
    ): LoggedWorkLedger =>
      new LoggedWorkLedger({
        processedEventsRepository: new ProcessedEventsRepositoryFake(
          ttlSeconds
        ),
        clock: () => now
      });

    it('tells an entry it noted from one it did not', async () => {
      await ledger.note(entry);

      expect(await ledger.hasReactedTo(entry)).toBe(true);
      expect(
        await ledger.hasReactedTo(CultivationLogEntryMother.forBed())
      ).toBe(false);
      expect(processedEventsRepository.claimed()).toEqual([
        `${REACTION}#${entry.id}@${entry.recordedAt.toISOString()}`
      ]);
    });

    it('takes an entry recorded again with the same id for another one', async () => {
      await ledger.note(entry);
      const again = CultivationLogEntryMother.forBed({
        id: entry.id,
        recordedAt: new Date(entry.recordedAt.getTime() + 1)
      });

      expect(await ledger.hasReactedTo(again)).toBe(false);
    });

    it.each([
      ['is as old as the claims last', 0, false],
      ['is older than the claims last', 1, true]
    ])('answers for an entry that %s', async (_case, extraMs, expected) => {
      const keeper = ledgerKeeping(
        FOURTEEN_DAYS,
        new Date(entry.recordedAt.getTime() + FOURTEEN_DAYS * 1000 + extraMs)
      );

      expect(await keeper.hasReactedTo(entry)).toBe(expected);
    });

    it('never forgets when the claims do not expire', async () => {
      const keeper = ledgerKeeping(undefined, new Date('2030-01-01'));

      expect(await keeper.hasReactedTo(entry)).toBe(false);
    });
  });
});
