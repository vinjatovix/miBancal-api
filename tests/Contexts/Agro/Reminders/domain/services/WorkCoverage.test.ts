import { randomBedId } from '../../../../../../src/Contexts/Agro/Beds/domain/BedId.js';
import type { PlantInstance } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/entities/PlantInstance.js';
import {
  CropEndReason,
  CropGrowthStatus
} from '../../../../../../src/Contexts/Agro/PlantInstances/domain/entities/types/index.js';
import { randomPlantInstanceId } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/PlantInstanceId.js';
import {
  createPlantId,
  randomPlantId
} from '../../../../../../src/Contexts/Agro/Plants/domain/PlantId.js';
import type {
  LoggedAction,
  LoggedActionType,
  WorkedCrop,
  WorkPlace
} from '../../../../../../src/Contexts/Agro/Reminders/domain/LoggedAction.js';
import { WorkCoverage } from '../../../../../../src/Contexts/Agro/Reminders/domain/services/WorkCoverage.js';
import type { ReminderTarget } from '../../../../../../src/Contexts/Agro/Reminders/domain/value-objects/ReminderTarget.js';
import { CalendarDate } from '../../../../../../src/shared/domain/value-objects/CalendarDate.js';
import {
  CultivationLogEntryMother,
  type EntryOverrides
} from '../../../CultivationLogs/domain/mothers/CultivationLogEntryMother.js';
import { PlantInstanceMother } from '../../../PlantInstances/domain/mothers/PlantInstanceMother.js';
import { ReminderMother } from '../mothers/ReminderMother.js';

const WORK_DAY = '2026-05-10';
const DAY = CalendarDate.parse(WORK_DAY, 'date');
const RECORDED_AT = CultivationLogEntryMother.RECORDED_AT;
const BEFORE_RECORDING = new Date(RECORDED_AT.getTime() - 1);
const AFTER_RECORDING = new Date(RECORDED_AT.getTime() + 1);

const bedId = randomBedId();
const otherBedId = randomBedId();
const tomatoes = randomPlantId();
const basil = randomPlantId();

const tomato = (): PlantInstance =>
  PlantInstanceMother.create({ bedId, plantId: tomatoes });
const basilPlant = (): PlantInstance =>
  PlantInstanceMother.create({ bedId, plantId: basil });

const bedWork = (overrides: EntryOverrides = {}): LoggedAction =>
  CultivationLogEntryMother.of(
    { type: 'pruning', scope: 'bed' },
    { bedId, date: WORK_DAY, ...overrides },
    'minimum'
  );

const workOnSpecies = (plantId: string): LoggedAction => bedWork({ plantId });

const cropWork = (crop: WorkedCrop): LoggedAction =>
  CultivationLogEntryMother.forCrop({
    bedId: crop.bedId,
    plantInstanceId: crop.id,
    date: WORK_DAY
  });

const wholeBed = (id = bedId): ReminderTarget =>
  ReminderMother.forBed(id).target;

const setOf = (crops: readonly WorkedCrop[], plannedIn = bedId) =>
  ReminderMother.forCrops(
    plannedIn,
    crops.map(({ id }) => id)
  ).target;

describe('WorkCoverage', () => {
  describe('work on a whole bed', () => {
    it('covers the reminder of that bed and of no other bed', () => {
      const coverage = new WorkCoverage([tomato(), basilPlant()]);

      expect(coverage.covers(bedWork(), wholeBed())).toBe(true);
      expect(coverage.covers(bedWork(), wholeBed(otherBedId))).toBe(false);
    });

    it('covers a set whose crops were all in the bed that day, wherever it was planned', () => {
      const crops = [tomato(), basilPlant()];

      expect(
        new WorkCoverage(crops).covers(bedWork(), setOf(crops, otherBedId))
      ).toBe(true);
    });

    it('does not cover a set with a crop that was in another bed or is not known', () => {
      const here = tomato();
      const elsewhere = PlantInstanceMother.create({ bedId: otherBedId });
      const coverage = new WorkCoverage([here, elsewhere]);

      expect(coverage.covers(bedWork(), setOf([here, elsewhere]))).toBe(false);
      expect(coverage.covers(bedWork(), setOf([here, tomato()]))).toBe(false);
    });

    it.each([
      ['before', '2026-05-09', false],
      ['on', WORK_DAY, false],
      ['after', '2026-05-11', true]
    ])(
      'looks at where a crop was that day when it moved away %s it',
      (_when, movedOn, covered) => {
        const moved = PlantInstanceMother.withTransplants(
          [bedId, otherBedId],
          [movedOn]
        );

        expect(
          new WorkCoverage([moved]).covers(bedWork(), setOf([moved]))
        ).toBe(covered);
      }
    );

    it('covers on the day of a move the crop that arrived that day', () => {
      const arrived = PlantInstanceMother.withTransplants(
        [otherBedId, bedId],
        [WORK_DAY]
      );

      expect(
        new WorkCoverage([arrived]).covers(bedWork(), setOf([arrived]))
      ).toBe(true);
    });
  });

  describe('work on one species of a bed', () => {
    it('covers the bed when no other species grew there that day', () => {
      const coverage = new WorkCoverage([tomato(), tomato()]);

      expect(coverage.covers(workOnSpecies(tomatoes), wholeBed())).toBe(true);
      expect(
        coverage.covers(workOnSpecies(tomatoes), wholeBed(otherBedId))
      ).toBe(false);
    });

    it('does not cover a mixed bed', () => {
      const coverage = new WorkCoverage([tomato(), basilPlant()]);

      expect(coverage.covers(workOnSpecies(tomatoes), wholeBed())).toBe(false);
    });

    it('covers the bed when the crops of the other species are already harvested', () => {
      const harvested = PlantInstanceMother.withGrowthStatus(
        CropGrowthStatus.HARVESTED,
        { bedId, plantId: basil }
      );

      expect(
        new WorkCoverage([tomato(), harvested]).covers(
          workOnSpecies(tomatoes),
          wholeBed()
        )
      ).toBe(true);
    });

    it('does not cover the bed when another species left it after that day', () => {
      const movedLater = PlantInstanceMother.withTransplants(
        [bedId, otherBedId],
        ['2026-05-11'],
        { plantId: basil }
      );

      expect(
        new WorkCoverage([tomato(), movedLater]).covers(
          workOnSpecies(tomatoes),
          wholeBed()
        )
      ).toBe(false);
    });

    it('covers a set only when all its crops are of that species', () => {
      const first = tomato();
      const second = tomato();
      const other = basilPlant();
      const coverage = new WorkCoverage([first, second, other]);

      expect(
        coverage.covers(workOnSpecies(tomatoes), setOf([first, second]))
      ).toBe(true);
      expect(
        coverage.covers(workOnSpecies(tomatoes), setOf([first, other]))
      ).toBe(false);
    });
  });

  describe('work on one crop', () => {
    it('covers the reminder of that crop alone, planned in any bed', () => {
      const crop = tomato();
      const coverage = new WorkCoverage([crop]);

      expect(coverage.covers(cropWork(crop), setOf([crop]))).toBe(true);
      expect(coverage.covers(cropWork(crop), setOf([crop], otherBedId))).toBe(
        true
      );
    });

    it('covers neither another crop, a set that holds more crops nor the bed while the others grow', () => {
      const crop = tomato();
      const others = [tomato(), tomato()];
      const coverage = new WorkCoverage([crop, ...others]);

      expect(coverage.covers(cropWork(crop), setOf([tomato()]))).toBe(false);
      expect(coverage.covers(cropWork(crop), setOf([crop, ...others]))).toBe(
        false
      );
      expect(coverage.covers(cropWork(crop), wholeBed())).toBe(false);
    });
  });

  describe('work that names its crops', () => {
    type Fate =
      | 'grows'
      | 'dead'
      | 'harvested'
      | 'moved later'
      | 'arrived later'
      | `${'removed' | 'removed later'} as ${CropEndReason}`;
    type Row = [
      label: string,
      fates: readonly [Fate, Fate, Fate],
      named: string,
      covered: boolean,
      reminders?: readonly ('bed' | 'set')[]
    ];

    const { HARVESTED, DEAD, MISTAKE, NOT_GERMINATED, THINNED, HANDED_OVER } =
      CropEndReason;

    const cropWith = (fate: Fate): PlantInstance => {
      const place = { bedId, plantId: tomatoes };

      switch (fate) {
        case 'grows':
          return PlantInstanceMother.create(place);
        case 'dead':
          return PlantInstanceMother.withGrowthStatus(
            CropGrowthStatus.DEAD,
            place
          );
        case 'harvested':
          return PlantInstanceMother.withGrowthStatus(
            CropGrowthStatus.HARVESTED,
            place
          );
        case 'moved later':
          return PlantInstanceMother.withTransplants(
            [bedId, otherBedId],
            ['2026-05-11']
          );
        case 'arrived later':
          return PlantInstanceMother.withTransplants(
            [otherBedId, bedId],
            ['2026-05-11']
          );
        default: {
          const [when, reason] = fate.split(' as ') as [string, CropEndReason];

          return PlantInstanceMother.removedWith(reason, undefined, {
            ...place,
            removedAt: when === 'removed' ? BEFORE_RECORDING : AFTER_RECORDING
          });
        }
      }
    };

    const byName = (crops: readonly PlantInstance[], named: string) =>
      [...named].map((letter) => crops['ABC'.indexOf(letter)]!);

    const actionsNaming = (
      crops: readonly PlantInstance[],
      overrides: EntryOverrides = {}
    ): LoggedAction[] => {
      const place = {
        bedId,
        date: WORK_DAY,
        recordedAt: RECORDED_AT,
        ...overrides
      };
      const [only, ...others] = crops;

      return [
        CultivationLogEntryMother.forCrops({
          ...place,
          plantInstanceIds: crops.map(({ id }) => id)
        }),
        ...(only !== undefined && others.length === 0
          ? [
              CultivationLogEntryMother.of(
                { type: 'watering', scope: 'instance' },
                { ...place, plantInstanceId: only.id }
              )
            ]
          : [])
      ];
    };

    const ROWS: Row[] = [
      ['all grow', ['grows', 'grows', 'grows'], 'AB', false],
      ['all grow', ['grows', 'grows', 'grows'], 'A', false],
      ['all grow', ['grows', 'grows', 'grows'], 'ABC', true],
      ['C is dead in the bed', ['grows', 'grows', 'dead'], 'AB', true],
      [
        'C is harvested in the bed',
        ['grows', 'grows', 'harvested'],
        'AB',
        true
      ],
      ['B and C are dead in the bed', ['grows', 'dead', 'dead'], 'A', true],
      ...[HARVESTED, DEAD, MISTAKE, NOT_GERMINATED, THINNED, HANDED_OVER].map(
        (reason): Row => [
          `C was removed as ${reason}`,
          ['grows', 'grows', `removed as ${reason}`],
          'AB',
          true
        ]
      ),
      ...[HARVESTED, DEAD, THINNED, HANDED_OVER].map((reason): Row => [
        `C was removed after the entry as ${reason}`,
        ['grows', 'grows', `removed later as ${reason}`],
        'AB',
        false
      ]),
      ...[MISTAKE, NOT_GERMINATED].map((reason): Row => [
        `C was removed after the entry as ${reason}`,
        ['grows', 'grows', `removed later as ${reason}`],
        'AB',
        true
      ]),
      [
        'A and B were removed and C grows',
        [`removed as ${HARVESTED}`, `removed as ${HARVESTED}`, 'grows'],
        'AB',
        false
      ],
      [
        'A and B were removed and C grows',
        [`removed as ${HARVESTED}`, `removed as ${HARVESTED}`, 'grows'],
        'C',
        true
      ],
      ...(
        [
          ['AB', true],
          ['C', true],
          ['A', false],
          ['AC', true]
        ] as const
      ).map(([named, covered]): Row => [
        'A and B were removed and C is dead in the bed',
        [`removed as ${HARVESTED}`, `removed as ${HARVESTED}`, 'dead'],
        named,
        covered
      ]),
      [
        'C was removed and A and B are harvested in the bed',
        ['harvested', 'harvested', `removed as ${HARVESTED}`],
        'AB',
        true
      ],
      [
        'all are harvested in the bed',
        ['harvested', 'harvested', 'harvested'],
        'AB',
        false
      ],
      [
        'all are harvested in the bed',
        ['harvested', 'harvested', 'harvested'],
        'ABC',
        true
      ],
      ...([HARVESTED, MISTAKE] as const).flatMap((reason): Row[] => {
        const fate = `removed as ${reason}` as const;

        return [
          [`all were removed as ${reason}`, [fate, fate, fate], 'AB', false],
          [`all were removed as ${reason}`, [fate, fate, fate], 'ABC', true]
        ];
      }),
      [
        'C moved to another bed after that day',
        ['grows', 'grows', 'moved later'],
        'AB',
        false
      ],
      [
        'C arrived after that day',
        ['grows', 'grows', 'arrived later'],
        'AB',
        true,
        ['bed']
      ],
      [
        'C arrived after that day',
        ['grows', 'grows', 'arrived later'],
        'AB',
        false,
        ['set']
      ]
    ];

    const CASES = ROWS.flatMap(
      ([label, fates, named, covered, reminders = ['bed', 'set']]) =>
        reminders.map(
          (reminder) => [reminder, label, named, covered, fates] as const
        )
    );

    it.each(CASES)(
      'for the reminder of a %s, when %s, naming %s covers it: %s',
      (reminder, _label, named, covered, fates) => {
        const crops = fates.map(cropWith);
        const coverage = new WorkCoverage(crops);
        const target = reminder === 'bed' ? wholeBed() : setOf(crops);

        expect(
          actionsNaming(byName(crops, named)).map((action) =>
            coverage.covers(action, target)
          )
        ).toEqual(actionsNaming(byName(crops, named)).map(() => covered));
      }
    );

    it('covers a set of some of its crops, planned in any bed', () => {
      const crops = [tomato(), basilPlant(), tomato()];
      const coverage = new WorkCoverage(crops);
      const [action] = actionsNaming(crops);

      expect(coverage.covers(action!, setOf(crops.slice(0, 2)))).toBe(true);
      expect(coverage.covers(action!, setOf(crops.slice(1), otherBedId))).toBe(
        true
      );
    });

    it('needs a crop that is no longer stored', () => {
      const known = tomato();
      const unknown = tomato();
      const coverage = new WorkCoverage([known]);

      for (const action of actionsNaming([known])) {
        expect(coverage.covers(action, setOf([known, unknown]))).toBe(false);
      }
      expect(
        coverage.covers(
          actionsNaming([known, unknown])[0]!,
          setOf([known, unknown])
        )
      ).toBe(true);
    });

    it('covers a mixed bed only when it names every species of it', () => {
      const tomatoPlants = Array.from({ length: 6 }, tomato);
      const basilPlants = Array.from({ length: 4 }, basilPlant);
      const all = [...tomatoPlants, ...basilPlants];
      const coverage = new WorkCoverage(all);

      expect(coverage.covers(actionsNaming(tomatoPlants)[0]!, wholeBed())).toBe(
        false
      );
      expect(coverage.covers(actionsNaming(all)[0]!, wholeBed())).toBe(true);
    });

    it('does not cover the reminder of another bed', () => {
      const crop = tomato();
      const coverage = new WorkCoverage([crop]);

      for (const action of actionsNaming([crop], { bedId: otherBedId })) {
        expect(coverage.covers(action, wholeBed())).toBe(false);
      }
    });

    it('does not cover a bed that had no crops that day', () => {
      const elsewhere = PlantInstanceMother.create({ bedId: otherBedId });

      for (const crops of [[], [elsewhere]]) {
        const coverage = new WorkCoverage(crops);

        for (const action of actionsNaming([elsewhere])) {
          expect(coverage.covers(action, wholeBed())).toBe(false);
        }
      }
    });

    it('never covers a bed with the transplant of its only crop, but covers the one of the crop', () => {
      const arrived = PlantInstanceMother.withTransplants(
        [otherBedId, bedId],
        [WORK_DAY]
      );
      const coverage = new WorkCoverage([arrived]);
      const move = CultivationLogEntryMother.of(
        { type: 'transplant', scope: 'instance' },
        { bedId, plantInstanceId: arrived.id, date: WORK_DAY }
      );

      expect(coverage.covers(move, wholeBed())).toBe(false);
      expect(coverage.covers(move, wholeBed(otherBedId))).toBe(false);
      expect(coverage.covers(move, setOf([arrived]))).toBe(true);
    });

    it('never covers a bed with the pricking out of its crops, but covers the one of the crops', () => {
      const arrived = PlantInstanceMother.withTransplants(
        [otherBedId, bedId],
        [WORK_DAY]
      );
      const coverage = new WorkCoverage([arrived]);
      const move = CultivationLogEntryMother.of(
        { type: 'prickingOut', scope: 'crops' },
        { bedId, plantInstanceIds: [arrived.id], date: WORK_DAY }
      );

      expect(coverage.covers(move, wholeBed())).toBe(false);
      expect(coverage.covers(move, wholeBed(otherBedId))).toBe(false);
      expect(coverage.covers(move, setOf([arrived]))).toBe(true);
    });
  });

  describe('a pricking out of several crops', () => {
    const moved = (): PlantInstance =>
      PlantInstanceMother.withTransplants([otherBedId, bedId], [WORK_DAY]);

    const prickingOut = (crops: readonly PlantInstance[]): LoggedAction =>
      CultivationLogEntryMother.of(
        { type: 'prickingOut', scope: 'crops' },
        {
          bedId,
          plantInstanceIds: crops.map(({ id }) => id),
          date: WORK_DAY,
          recordedAt: RECORDED_AT
        }
      );

    it('covers the reminder of each crop and not the one of them together', () => {
      const [first, second] = [moved(), moved()];
      const coverage = new WorkCoverage([first, second]);
      const entry = prickingOut([first, second]);

      expect(coverage.covers(entry, setOf([first]))).toBe(true);
      expect(coverage.covers(entry, setOf([second]))).toBe(true);
      expect(coverage.covers(entry, setOf([first, second]))).toBe(false);
    });

    it.each<[string, CropGrowthStatus, boolean]>([
      ['is dead', CropGrowthStatus.DEAD, true],
      ['lives', CropGrowthStatus.GROWING, false]
    ])(
      'looks at whether the crop that shares the reminder %s',
      (_case, growthStatus, covered) => {
        const [first, second] = [moved(), moved()];
        const sharing = PlantInstanceMother.withGrowthStatus(growthStatus, {
          bedId
        });

        expect(
          new WorkCoverage([first, second, sharing]).covers(
            prickingOut([first, second]),
            setOf([first, sharing])
          )
        ).toBe(covered);
      }
    );

    it('never covers a whole bed', () => {
      const [first, second] = [moved(), moved()];
      const coverage = new WorkCoverage([first, second]);
      const entry = prickingOut([first, second]);

      expect(coverage.covers(entry, wholeBed())).toBe(false);
      expect(coverage.covers(entry, wholeBed(otherBedId))).toBe(false);
    });

    it('does not change that a watering of several crops covers their reminder', () => {
      const [first, second] = [moved(), moved()];
      const watering = CultivationLogEntryMother.forCrops({
        bedId,
        date: WORK_DAY,
        recordedAt: RECORDED_AT,
        plantInstanceIds: [first.id, second.id]
      });

      expect(
        new WorkCoverage([first, second]).covers(
          watering,
          setOf([first, second])
        )
      ).toBe(true);
    });
  });

  describe('work on a whole bed whose crops ended', () => {
    const removedTomato = (removedAt: Date): PlantInstance =>
      PlantInstanceMother.removedWith(CropEndReason.HARVESTED, undefined, {
        bedId,
        plantId: tomatoes,
        removedAt
      });
    const dead = (plantId: string): PlantInstance =>
      PlantInstanceMother.withGrowthStatus(CropGrowthStatus.DEAD, {
        bedId: otherBedId,
        plantId: createPlantId(plantId)
      });

    it('does not need a dead crop of a set, wherever it stands and whatever its species', () => {
      const here = tomato();
      const elsewhere = dead(basil);
      const coverage = new WorkCoverage([here, elsewhere]);

      for (const action of [bedWork(), workOnSpecies(tomatoes)]) {
        expect(coverage.covers(action, setOf([here, elsewhere]))).toBe(true);
      }
    });

    it.each([
      ['before', BEFORE_RECORDING, true],
      ['after', AFTER_RECORDING, false]
    ])(
      'counts a crop of another species removed %s the entry was recorded: covered %s',
      (_when, removedAt, covered) => {
        const crops = [removedTomato(removedAt), basilPlant()];
        const work = bedWork({ plantId: basil, recordedAt: RECORDED_AT });
        const coverage = new WorkCoverage(crops);

        expect(coverage.covers(work, wholeBed())).toBe(covered);
        expect(coverage.covers(work, setOf(crops))).toBe(covered);
      }
    );

    const pepper = randomPlantId();

    it.each([
      ['the species that was removed', tomatoes, true],
      ['the species that is dead there', basil, true],
      ['a species that was not there', pepper, false]
    ])(
      'after the tomatoes were removed and the basil died, work on %s covers the bed: %s',
      (_label, plantId, covered) => {
        const deadBasil = PlantInstanceMother.withGrowthStatus(
          CropGrowthStatus.DEAD,
          { bedId, plantId: basil }
        );
        const coverage = new WorkCoverage([
          removedTomato(BEFORE_RECORDING),
          deadBasil
        ]);

        expect(
          coverage.covers(
            bedWork({ plantId, recordedAt: RECORDED_AT }),
            wholeBed()
          )
        ).toBe(covered);
      }
    );

    it('needs both species when both were harvested and removed', () => {
      const coverage = new WorkCoverage([
        removedTomato(BEFORE_RECORDING),
        PlantInstanceMother.removedWith(CropEndReason.HARVESTED, undefined, {
          bedId,
          plantId: basil,
          removedAt: BEFORE_RECORDING
        })
      ]);

      expect(
        coverage.covers(
          bedWork({ plantId: tomatoes, recordedAt: RECORDED_AT }),
          wholeBed()
        )
      ).toBe(false);
    });

    it.each([
      ['both species are harvested in the bed', 2],
      ['there were no crops', 0]
    ])('takes work on any species when %s', (_label, count) => {
      const crops = [tomatoes, basil].slice(0, count).map((plantId) =>
        PlantInstanceMother.withGrowthStatus(CropGrowthStatus.HARVESTED, {
          bedId,
          plantId
        })
      );

      expect(
        new WorkCoverage(crops).covers(workOnSpecies(pepper), wholeBed())
      ).toBe(true);
    });
  });

  describe('the places whose work covers a target', () => {
    const actionAt = (place: WorkPlace): LoggedAction => {
      switch (place.scope) {
        case 'bed':
          return bedWork({
            bedId: place.bedId,
            recordedAt: RECORDED_AT,
            ...(place.plantId !== undefined && { plantId: place.plantId })
          });
        case 'anySpeciesOfBed':
          return bedWork({
            bedId: place.bedId,
            plantId: randomPlantId(),
            recordedAt: RECORDED_AT
          });
        case 'instance':
          return CultivationLogEntryMother.forCrop({
            bedId,
            plantInstanceId: place.plantInstanceId,
            date: WORK_DAY,
            recordedAt: RECORDED_AT
          });
        case 'crops':
          return CultivationLogEntryMother.forCrops({
            bedId,
            plantInstanceIds: [...place.plantInstanceIds],
            date: WORK_DAY,
            recordedAt: RECORDED_AT
          });
      }
    };

    const first = tomato();
    const second = tomato();
    const other = basilPlant();
    const away = PlantInstanceMother.create({
      bedId: otherBedId,
      plantId: tomatoes
    });
    const harvested = PlantInstanceMother.withGrowthStatus(
      CropGrowthStatus.HARVESTED,
      { bedId, plantId: basil }
    );
    const unknown = randomPlantInstanceId();

    const [removed, removedToo] = [tomatoes, tomatoes].map((plantId) =>
      PlantInstanceMother.removedWith(CropEndReason.HARVESTED, undefined, {
        bedId,
        plantId,
        removedAt: BEFORE_RECORDING
      })
    ) as [PlantInstance, PlantInstance];

    const ofBed: WorkPlace = { scope: 'bed', bedId };
    const ofTomatoes: WorkPlace = { scope: 'bed', bedId, plantId: tomatoes };
    const ofBasil: WorkPlace = { scope: 'bed', bedId, plantId: basil };
    const ofAnySpecies: WorkPlace = { scope: 'anySpeciesOfBed', bedId };
    const naming = (
      ...crops: readonly Pick<PlantInstance, 'id'>[]
    ): WorkPlace[] => {
      const ids = crops.map(({ id }) => id);

      return [
        ...(ids.length === 1
          ? [{ scope: 'instance', plantInstanceId: ids[0]! } as const]
          : []),
        { scope: 'crops', plantInstanceIds: ids }
      ];
    };

    it.each<
      [string, PlantInstance[], ReminderTarget, WorkPlace[], LoggedActionType?]
    >([
      [
        'a bed with one species: the bed, the bed with that species, and its crops',
        [first, second],
        wholeBed(),
        [ofBed, ofTomatoes, ...naming(first, second)]
      ],
      [
        'a mixed bed: the bed and its crops',
        [first, other],
        wholeBed(),
        [ofBed, ...naming(first, other)]
      ],
      [
        'a bed without crops: the bed, and the bed with any species',
        [],
        wholeBed(),
        [ofBed, ofAnySpecies]
      ],
      [
        'a bed whose only crop is harvested: the bed, the bed with any species, and that crop',
        [harvested],
        wholeBed(),
        [ofBed, ofAnySpecies, ...naming(harvested)]
      ],
      [
        'a bed with a crop removed before the entry: nothing asks for that crop',
        [first, removed, other],
        wholeBed(),
        [ofBed, ...naming(first, other)]
      ],
      [
        'a bed where no crop lives: its two groups, each with its places',
        [removed, removedToo, harvested],
        wholeBed(),
        [
          ofBed,
          ofTomatoes,
          ofBasil,
          ...naming(removed, removedToo),
          ...naming(harvested)
        ]
      ],
      [
        'the transplant of a bed: no crops',
        [first],
        wholeBed(),
        [ofBed, ofTomatoes],
        'transplant'
      ],
      [
        'the pricking out of a bed: no crops',
        [first],
        wholeBed(),
        [ofBed, ofTomatoes],
        'prickingOut'
      ],
      [
        'a growing crop and a harvested one of another species: the growing one decides',
        [first, harvested],
        setOf([first, harvested]),
        [ofBed, ofTomatoes, ...naming(first)]
      ],
      [
        'several crops of one species: their bed, their bed with that species, and them',
        [first, second, other],
        setOf([first, second]),
        [ofBed, ofTomatoes, ...naming(first, second)]
      ],
      [
        'crops of several species: their bed and them',
        [first, other],
        setOf([first, other]),
        [ofBed, ...naming(first, other)]
      ],
      [
        'one crop: its bed, its bed with its species, and the crop',
        [first, other],
        setOf([first]),
        [ofBed, ofTomatoes, ...naming(first)]
      ],
      [
        'crops in several beds: only them',
        [first, away],
        setOf([first, away]),
        naming(first, away)
      ],
      [
        'a crop that is not known: the crop only',
        [],
        ReminderMother.forCrop(bedId, unknown).target,
        naming({ id: unknown })
      ]
    ])('for %s', (_label, crops, target, expected, type = 'pruning') => {
      const coverage = new WorkCoverage(crops);

      const places = coverage.placesCovering(target, {
        type,
        date: DAY,
        recordedAt: RECORDED_AT
      });

      expect(places).toEqual(expected);
      expect(
        places.every((place) => coverage.covers(actionAt(place), target))
      ).toBe(true);
    });
  });
});
