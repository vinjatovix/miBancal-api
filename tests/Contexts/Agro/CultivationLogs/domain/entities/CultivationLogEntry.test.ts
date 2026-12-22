import {
  ANOMALY_CATEGORIES,
  type AnomalyCategory
} from '../../../../../../src/Contexts/Agro/Anomalies/domain/entities/types/AnomalyCategory.js';
import {
  createBedId,
  randomBedId
} from '../../../../../../src/Contexts/Agro/Beds/domain/BedId.js';
import { randomCultivationLogEntryId } from '../../../../../../src/Contexts/Agro/CultivationLogs/domain/CultivationLogEntryId.js';
import { CultivationLogEntry } from '../../../../../../src/Contexts/Agro/CultivationLogs/domain/entities/CultivationLogEntry.js';
import type { CropSnapshot } from '../../../../../../src/Contexts/Agro/CultivationLogs/domain/entities/types/index.js';
import {
  LOG_NOTES_MAX_LENGTH,
  ReportedWork
} from '../../../../../../src/Contexts/Agro/CultivationLogs/domain/value-objects/ReportedWork.js';
import { randomPlantInstanceId } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/PlantInstanceId.js';
import { randomPlantId } from '../../../../../../src/Contexts/Agro/Plants/domain/PlantId.js';
import { randomUserId } from '../../../../../../src/Contexts/Auth/domain/UserId.js';
import { AggregateRoot } from '../../../../../../src/Contexts/shared/domain/entities/AggregateRoot.js';
import { domainErrorFields } from '../../../../../shared/domain/errors/domainErrorFields.js';
import {
  CultivationLogEntryMother,
  type EntryKind
} from '../mothers/CultivationLogEntryMother.js';
import { LoggedCropMother } from '../mothers/LoggedCropMother.js';

const NOW = new Date('2026-12-10T18:20:00.000Z');
const BED_WATERING = { type: 'watering', scope: 'bed' } as const;
const CROP_WATERING = { type: 'watering', scope: 'instance' } as const;
const BED_TREATMENT = { type: 'treatment', scope: 'bed' } as const;
const CROP_TRANSPLANT = { type: 'transplant', scope: 'instance' } as const;
const BED_HARVEST = { type: 'harvest', scope: 'bed' } as const;
const BED_TRANSPLANT = { type: 'transplant', scope: 'bed' } as const;

describe('CultivationLogEntry', () => {
  describe('restoring a stored entry', () => {
    it.each(CultivationLogEntryMother.KINDS)(
      'keeps every field of a $type with scope $scope',
      (kind) => {
        const full = CultivationLogEntryMother.primitives(kind);
        const minimum = CultivationLogEntryMother.primitives(
          kind,
          {},
          'minimum'
        );

        expect(
          CultivationLogEntry.fromPrimitives(full).toPrimitives()
        ).toStrictEqual(full);
        expect(
          CultivationLogEntry.fromPrimitives(minimum).toPrimitives()
        ).toStrictEqual(minimum);
      }
    );

    it('leaves no key for a field the entry does not hold', () => {
      const primitives =
        CultivationLogEntryMother.withoutOptionalFields().toPrimitives();

      expect(new Set(Object.keys(primitives))).toEqual(
        new Set([
          'id',
          'userId',
          'scope',
          'bedId',
          'type',
          'date',
          'recordedAt'
        ])
      );
    });

    it.each([
      ['bed', CultivationLogEntryMother.forBed()],
      ['crop', CultivationLogEntryMother.forCrop()]
    ])(
      'stands in the log by the day, the instant of recording and the id of a %s entry',
      (_label, entry) => {
        const { date, recordedAt, id } = entry.toPrimitives();

        expect(entry.position).toStrictEqual({ date, recordedAt, id });
      }
    );

    it('does not compare the day with today', () => {
      const entry = CultivationLogEntryMother.forBed({ date: '2999-01-01' });

      expect(entry.date.toString()).toBe('2999-01-01');
    });

    const bedEntry = CultivationLogEntryMother.primitives({
      type: 'watering',
      scope: 'bed'
    });
    const { plantInstanceId: _crop, ...entryWithoutItsCrop } =
      CultivationLogEntryMother.primitives({
        type: 'pruning',
        scope: 'instance'
      });

    it.each([
      ['an unknown type', { ...bedEntry, type: 'sowing' }, 'type'],
      ['an unknown scope', { ...bedEntry, scope: 'garden' }, 'scope'],
      [
        'a bed entry that names a crop',
        { ...bedEntry, plantInstanceId: randomPlantInstanceId() },
        'plantInstanceId'
      ],
      ['a crop entry without its crop', entryWithoutItsCrop, 'plantInstanceId'],
      [
        'a transplant of a whole bed',
        {
          ...bedEntry,
          type: 'transplant',
          details: CultivationLogEntryMother.detailsOf('transplant')
        },
        'scope'
      ],
      ['blank notes', { ...bedEntry, notes: '  ' }, 'notes']
    ])('refuses %s', (_label, stored, field) => {
      expect(
        domainErrorFields(() => CultivationLogEntry.fromPrimitives(stored))
      ).toEqual([field]);
    });
  });

  describe('reporting work before anything is read', () => {
    const report = (
      overrides: Parameters<typeof CultivationLogEntryMother.input>[1]
    ): ReportedWork =>
      ReportedWork.create(
        CultivationLogEntryMother.input(BED_WATERING, overrides),
        NOW
      );

    it('accepts the day that has already started at UTC+14', () => {
      expect(report({ date: '2026-12-11' }).date.toString()).toBe('2026-12-11');
    });

    it.each([
      [
        'a day that has started nowhere on Earth',
        { date: '2026-12-12' },
        'date'
      ],
      ['a day that does not exist', { date: '2026-02-30' }, 'date'],
      ['blank notes', { notes: ' ' }, 'notes'],
      [
        'notes over the limit',
        { notes: 'a'.repeat(LOG_NOTES_MAX_LENGTH + 1) },
        'notes'
      ],
      [
        'a transplant of a whole bed',
        {
          type: 'transplant',
          details: CultivationLogEntryMother.detailsOf('transplant')
        },
        'scope'
      ]
    ])('refuses %s', (_label, overrides, field) => {
      expect(domainErrorFields(() => report(overrides))).toEqual([field]);
    });

    it('accepts notes of exactly 1000 characters', () => {
      const notes = 'a'.repeat(1000);

      expect(report({ notes }).notes).toBe(notes);
    });

    it('keeps the notes trimmed', () => {
      expect(report({ notes: '  Under the leaves ' }).notes).toBe(
        'Under the leaves'
      );
    });

    it.each([
      [
        'the scope before the target',
        { scope: 'garden', bedId: undefined },
        'scope'
      ],
      [
        'the type before the target',
        { type: 'sowing', bedId: undefined },
        'type'
      ],
      [
        'that only crops are transplanted before the day',
        {
          type: 'transplant',
          details: CultivationLogEntryMother.detailsOf('transplant'),
          date: 'x'
        },
        'scope'
      ],
      ['the target before the day', { bedId: undefined, date: 'x' }, 'bedId'],
      [
        'the day before the details',
        { date: 'x', details: { amountLiters: 0 } },
        'date'
      ],
      [
        'the details before the notes',
        { details: { amountLiters: 0 }, notes: ' ' },
        'details.amountLiters'
      ]
    ])('checks %s', (_label, overrides, field) => {
      expect(domainErrorFields(() => report(overrides))).toEqual([field]);
    });
  });

  describe('recording work on a bed', () => {
    it('keeps what the gardener reported, the owner and the instant it was recorded', () => {
      const {
        id: _id,
        userId: _userId,
        ...given
      } = CultivationLogEntryMother.input(BED_WATERING);
      const entry = CultivationLogEntry.record({
        id: randomCultivationLogEntryId(),
        userId: randomUserId(),
        bedId: createBedId(given.bedId ?? ''),
        reported: ReportedWork.create(given, NOW),
        recordedAt: NOW
      });

      expect(entry.toPrimitives()).toStrictEqual({
        ...given,
        id: entry.id,
        userId: entry.userId,
        recordedAt: NOW
      });
    });
  });

  describe('recording work with historical entity snapshots', () => {
    it('returns snapshots through getters when provided', () => {
      const {
        id: _id,
        userId: _userId,
        ...given
      } = CultivationLogEntryMother.input(BED_WATERING);
      const bedName = 'Bancal Tomates Norte';
      const locationId = 'location-123';
      const locationName = 'Huerto Principal';
      const originBedName = 'Bancal Semillero';
      const cropsSnapshot: CropSnapshot[] = [
        {
          plantInstanceId: randomPlantInstanceId(),
          plantId: randomPlantId()
        }
      ];

      const entry = CultivationLogEntry.record({
        id: randomCultivationLogEntryId(),
        userId: randomUserId(),
        bedId: createBedId(given.bedId ?? ''),
        reported: ReportedWork.create(given, NOW),
        recordedAt: NOW,
        bedName,
        locationId,
        locationName,
        originBedName,
        cropsSnapshot
      });

      expect(entry.bedName).toBe(bedName);
      expect(entry.locationId).toBe(locationId);
      expect(entry.locationName).toBe(locationName);
      expect(entry.originBedName).toBe(originBedName);
      expect(entry.cropsSnapshot).toStrictEqual(cropsSnapshot);
    });

    it('preserves snapshots in primitives when provided', () => {
      const {
        id: _id,
        userId: _userId,
        ...given
      } = CultivationLogEntryMother.input(BED_WATERING);
      const bedName = 'Bancal Tomates Norte';
      const locationId = 'location-123';
      const locationName = 'Huerto Principal';
      const originBedName = 'Bancal Semillero';
      const cropsSnapshot: CropSnapshot[] = [
        {
          plantInstanceId: randomPlantInstanceId(),
          plantId: randomPlantId()
        }
      ];

      const entry = CultivationLogEntry.record({
        id: randomCultivationLogEntryId(),
        userId: randomUserId(),
        bedId: createBedId(given.bedId ?? ''),
        reported: ReportedWork.create(given, NOW),
        recordedAt: NOW,
        bedName,
        locationId,
        locationName,
        originBedName,
        cropsSnapshot
      });

      expect(entry.toPrimitives()).toMatchObject({
        bedName,
        locationId,
        locationName,
        originBedName,
        cropsSnapshot
      });
    });

    it('returns null for optional names and empty array for cropsSnapshot when omitted', () => {
      const {
        id: _id,
        userId: _userId,
        ...given
      } = CultivationLogEntryMother.input(BED_WATERING);

      const entry = CultivationLogEntry.record({
        id: randomCultivationLogEntryId(),
        userId: randomUserId(),
        bedId: createBedId(given.bedId ?? ''),
        reported: ReportedWork.create(given, NOW),
        recordedAt: NOW
      });

      expect(entry.bedName).toBeNull();
      expect(entry.locationId).toBeNull();
      expect(entry.locationName).toBeNull();
      expect(entry.originBedName).toBeNull();
      expect(entry.cropsSnapshot).toStrictEqual([]);
    });

    it('does not include snapshots in primitives when omitted', () => {
      const {
        id: _id,
        userId: _userId,
        ...given
      } = CultivationLogEntryMother.input(BED_WATERING);

      const entry = CultivationLogEntry.record({
        id: randomCultivationLogEntryId(),
        userId: randomUserId(),
        bedId: createBedId(given.bedId ?? ''),
        reported: ReportedWork.create(given, NOW),
        recordedAt: NOW
      });

      const primitives = entry.toPrimitives();

      expect(primitives).not.toHaveProperty('bedName');
      expect(primitives).not.toHaveProperty('locationId');
      expect(primitives).not.toHaveProperty('locationName');
      expect(primitives).not.toHaveProperty('originBedName');
      expect(primitives).not.toHaveProperty('cropsSnapshot');
    });
  });

  describe('restoring historical location and origin bed snapshots from primitives', () => {
    it.each([
      [
        'locationName',
        { locationName: 'Huerto Principal' },
        'Huerto Principal',
        (entry: CultivationLogEntry) => entry.locationName
      ],
      [
        'originBedName',
        { originBedName: 'Bancal Semillero' },
        'Bancal Semillero',
        (entry: CultivationLogEntry) => entry.originBedName
      ]
    ] as const)(
      'exposes %s through its getter when provided in primitives',
      (_field, overrides, value, getter) => {
        const stored = CultivationLogEntryMother.primitives(
          BED_WATERING,
          overrides
        );

        const entry = CultivationLogEntry.fromPrimitives(stored);

        expect(getter(entry)).toBe(value);
      }
    );

    it.each([
      [
        'locationName',
        { locationName: 'Huerto Principal' },
        'Huerto Principal'
      ],
      [
        'originBedName',
        { originBedName: 'Bancal Semillero' },
        'Bancal Semillero'
      ]
    ] as const)(
      'preserves %s in primitives when provided',
      (field, overrides, value) => {
        const stored = CultivationLogEntryMother.primitives(
          BED_WATERING,
          overrides
        );

        const entry = CultivationLogEntry.fromPrimitives(stored);

        expect(entry.toPrimitives()[field]).toBe(value);
      }
    );

    it.each([
      ['locationName', (entry: CultivationLogEntry) => entry.locationName],
      ['originBedName', (entry: CultivationLogEntry) => entry.originBedName]
    ] as const)(
      'returns null for %s when omitted in primitives',
      (_field, getter) => {
        const stored = CultivationLogEntryMother.primitives(BED_WATERING);

        const entry = CultivationLogEntry.fromPrimitives(stored);

        expect(getter(entry)).toBeNull();
      }
    );

    it.each([
      [
        'locationName',
        { locationName: null },
        (entry: CultivationLogEntry) => entry.locationName
      ],
      [
        'originBedName',
        { originBedName: null },
        (entry: CultivationLogEntry) => entry.originBedName
      ]
    ] as const)(
      'returns null for %s when explicitly null in primitives',
      (_field, overrides, getter) => {
        const stored = CultivationLogEntryMother.primitives(
          BED_WATERING,
          overrides
        );

        const entry = CultivationLogEntry.fromPrimitives(stored);

        expect(getter(entry)).toBeNull();
      }
    );

    it.each(['locationName', 'originBedName'] as const)(
      'does not include %s in primitives when omitted',
      (field) => {
        const stored = CultivationLogEntryMother.primitives(BED_WATERING);

        const entry = CultivationLogEntry.fromPrimitives(stored);

        expect(entry.toPrimitives()).not.toHaveProperty(field);
      }
    );

    it.each([
      ['locationName', { locationName: null }],
      ['originBedName', { originBedName: null }]
    ] as const)(
      'preserves null for %s in primitives when explicitly null',
      (field, overrides) => {
        const stored = CultivationLogEntryMother.primitives(
          BED_WATERING,
          overrides
        );

        const entry = CultivationLogEntry.fromPrimitives(stored);

        expect(entry.toPrimitives()[field]).toBeNull();
      }
    );
  });

  describe('announcing the recorded work', () => {
    const recorded = (
      kind: EntryKind,
      anomalyCategory?: AnomalyCategory
    ): CultivationLogEntry => {
      const input = CultivationLogEntryMother.input(kind);

      return CultivationLogEntry.record({
        id: randomCultivationLogEntryId(),
        userId: randomUserId(),
        bedId: randomBedId(),
        reported: ReportedWork.create(input, NOW),
        recordedAt: NOW,
        anomalyCategory
      });
    };

    it('announces work on a bed once, dated at the instant it was recorded, without a crop', () => {
      const entry = recorded(BED_WATERING);

      const [event, ...others] = entry.pullDomainEvents();

      expect(others).toEqual([]);
      expect(event?.toPrimitives()).toStrictEqual({
        eventId: event?.eventId,
        eventName: 'cultivation-log-entry.recorded',
        aggregateId: entry.id,
        occurredAt: NOW.toISOString(),
        payload: {
          cultivationLogEntryId: entry.id,
          ownerId: entry.userId,
          bedId: entry.bedId,
          type: 'watering',
          date: entry.date.toString()
        }
      });
    });

    it('names the crop when the work was done on one', () => {
      const entry = recorded(CROP_WATERING);

      expect(entry.pullDomainEvents()[0]?.payload).toStrictEqual({
        cultivationLogEntryId: entry.id,
        ownerId: entry.userId,
        bedId: entry.bedId,
        plantInstanceId: entry.plantInstanceId,
        type: 'watering',
        date: entry.date.toString()
      });
    });

    it.each(CultivationLogEntryMother.KINDS)(
      'leaves the notes, the details, the species and the anomaly of a $type with scope $scope out of the announcement',
      (kind) => {
        const [event] = recorded(kind).pullDomainEvents();

        expect(
          Object.keys(event?.payload ?? {}).filter(
            (key) => key !== 'plantInstanceId'
          )
        ).toEqual([
          'cultivationLogEntryId',
          'ownerId',
          'bedId',
          'type',
          'date'
        ]);
      }
    );

    it('announces nothing for a stored entry', () => {
      expect(CultivationLogEntryMother.forBed().pullDomainEvents()).toEqual([]);
    });

    it('announces nothing for a treatment refused for the category of its anomaly', () => {
      const announce = jest.spyOn(AggregateRoot.prototype, 'record');

      expect(
        domainErrorFields(() => recorded(BED_TREATMENT, 'disease'))
      ).toEqual(['details.target']);
      expect(announce).not.toHaveBeenCalled();

      announce.mockRestore();
    });
  });

  describe('the anomaly an entry names', () => {
    it.each([
      ['treatment', 'full', CultivationLogEntryMother.ANOMALY_SLUG],
      ['treatment', 'minimum', undefined],
      ['recovery', 'full', CultivationLogEntryMother.ANOMALY_SLUG],
      ['watering', 'full', undefined]
    ] as const)('of a %s with %s details is %s', (type, level, slug) => {
      const entry = CultivationLogEntryMother.of(
        { type, scope: 'bed' },
        {},
        level
      );

      expect(entry.anomalySlug).toBe(slug);
    });
  });

  describe('the species of a bed harvest', () => {
    const recordHarvest = (
      overrides: Parameters<typeof CultivationLogEntryMother.input>[1] = {}
    ): CultivationLogEntry => {
      const input = CultivationLogEntryMother.input(BED_HARVEST, overrides);

      return CultivationLogEntry.record({
        id: randomCultivationLogEntryId(),
        userId: randomUserId(),
        bedId: createBedId(input.bedId ?? ''),
        reported: ReportedWork.create(input, NOW),
        recordedAt: NOW
      });
    };
    const { plantId: _plant, ...harvestWithoutSpecies } =
      CultivationLogEntryMother.primitives(BED_HARVEST);

    it('keeps the plant the gardener named', () => {
      const plantId = randomPlantId();

      const entry = recordHarvest({ plantId });

      expect(entry.plantId).toBe(plantId);
      expect(entry.toPrimitives().plantId).toBe(plantId);
    });

    it('refuses a harvest that names no plant', () => {
      expect(
        domainErrorFields(() => recordHarvest({ plantId: undefined }))
      ).toEqual(['plantId']);
    });

    it('refuses a stored harvest that names no plant', () => {
      expect(
        domainErrorFields(() =>
          CultivationLogEntry.fromPrimitives(harvestWithoutSpecies)
        )
      ).toEqual(['plantId']);
    });

    it.each([
      [
        'the target before the plant',
        BED_HARVEST,
        { bedId: undefined, plantId: 'north-bed' },
        'bedId'
      ],
      [
        'that only a crop moves before the plant',
        BED_TRANSPLANT,
        { plantId: randomPlantId() },
        'scope'
      ],
      [
        'the plant before the day',
        BED_HARVEST,
        { plantId: 'north-bed', date: '2999-01-01' },
        'plantId'
      ]
    ])('checks %s', (_label, kind, overrides, field) => {
      expect(
        domainErrorFields(() =>
          ReportedWork.create(
            CultivationLogEntryMother.input(kind, overrides),
            NOW
          )
        )
      ).toEqual([field]);
    });
  });

  describe('work that takes no species', () => {
    const kindsThatRefuseASpecies = CultivationLogEntryMother.KINDS.filter(
      ({ scope, type }) =>
        scope === 'instance' || !['harvest', 'pruning'].includes(type)
    );
    const record = (
      kind: (typeof kindsThatRefuseASpecies)[number],
      overrides: Parameters<typeof CultivationLogEntryMother.input>[1] = {}
    ): CultivationLogEntry =>
      CultivationLogEntry.record({
        id: randomCultivationLogEntryId(),
        userId: randomUserId(),
        bedId: randomBedId(),
        reported: ReportedWork.create(
          CultivationLogEntryMother.input(kind, overrides),
          NOW
        ),
        recordedAt: NOW
      });

    it.each(kindsThatRefuseASpecies)(
      'refuses a $type with scope $scope that names a plant',
      (kind) => {
        expect(
          domainErrorFields(() => record(kind, { plantId: randomPlantId() }))
        ).toEqual(['plantId']);
      }
    );

    it.each(kindsThatRefuseASpecies)(
      'refuses a stored $type with scope $scope that names a plant',
      (kind) => {
        const stored = CultivationLogEntryMother.primitives(kind, {
          plantId: randomPlantId()
        });

        expect(
          domainErrorFields(() => CultivationLogEntry.fromPrimitives(stored))
        ).toEqual(['plantId']);
      }
    );

    it.each(kindsThatRefuseASpecies)(
      'keeps no plant for a $type with scope $scope that names none',
      (kind) => {
        expect(record(kind).toPrimitives()).not.toHaveProperty('plantId');
      }
    );
  });

  describe('finding the bed of work on a crop', () => {
    it('takes the bed the crop was in that day', () => {
      const bedOfThatDay = randomBedId();
      const bedOn = jest.fn(() => bedOfThatDay);
      const reported = ReportedWork.create(
        CultivationLogEntryMother.input(CROP_WATERING),
        NOW
      );

      const bedId = reported.bedIn(LoggedCropMother.create({ bedOn }));

      expect(bedId).toBe(bedOfThatDay);
      expect(bedOn).toHaveBeenCalledWith(reported.date);
    });

    it('refuses a day the crop was in no bed', () => {
      const reported = ReportedWork.create(
        CultivationLogEntryMother.input(CROP_WATERING),
        NOW
      );

      expect(
        domainErrorFields(() => reported.bedIn(LoggedCropMother.inNoBed()))
      ).toEqual(['date']);
    });

    it('takes the destination of the move a transplant matches, whatever bed the crop ended that day in', () => {
      const details = CultivationLogEntryMother.detailsOf('transplant');
      const bedOn = jest.fn();
      const hasMoved = jest.fn(() => true);
      const reported = ReportedWork.create(
        CultivationLogEntryMother.input(CROP_TRANSPLANT, { details }),
        NOW
      );

      const bedId = reported.bedIn(
        LoggedCropMother.create({ bedOn, hasMoved })
      );

      expect(bedId).toBe(details.toBedId);
      expect(hasMoved).toHaveBeenCalledWith({ on: reported.date, ...details });
      expect(bedOn).not.toHaveBeenCalled();
    });

    it('refuses a transplant that matches no recorded move', () => {
      const reported = ReportedWork.create(
        CultivationLogEntryMother.input(CROP_TRANSPLANT),
        NOW
      );

      expect(
        domainErrorFields(() => reported.bedIn(LoggedCropMother.create()))
      ).toEqual(['date']);
    });
  });

  describe('recording work that names an anomaly', () => {
    const treat = (
      target: string,
      anomalyCategory?: AnomalyCategory
    ): CultivationLogEntry => {
      const input = CultivationLogEntryMother.input(BED_TREATMENT, {
        details: {
          ...CultivationLogEntryMother.detailsOf('treatment', 'minimum'),
          target,
          ...(anomalyCategory !== undefined && {
            anomalySlug: CultivationLogEntryMother.ANOMALY_SLUG
          })
        }
      });

      return CultivationLogEntry.record({
        id: randomCultivationLogEntryId(),
        userId: randomUserId(),
        bedId: createBedId(input.bedId ?? ''),
        reported: ReportedWork.create(input, NOW),
        anomalyCategory,
        recordedAt: NOW
      });
    };

    it.each([
      ['pest', 'pest'],
      ['disease', 'fungus'],
      ['disease', 'disease'],
      ['disorder', 'pest'],
      ['disorder', 'fungus'],
      ['disorder', 'disease']
    ] as const)(
      'accepts a %s fought with a treatment against %s',
      (category, target) => {
        expect(treat(target, category).details).toMatchObject({
          target,
          anomalySlug: CultivationLogEntryMother.ANOMALY_SLUG
        });
      }
    );

    it.each([
      ['pest', 'fungus'],
      ['pest', 'disease'],
      ['disease', 'pest']
    ] as const)(
      'refuses a %s fought with a treatment against %s',
      (category, target) => {
        expect(domainErrorFields(() => treat(target, category))).toEqual([
          'details.target'
        ]);
      }
    );

    it('accepts a treatment that names no anomaly', () => {
      expect(treat('pest').details).not.toHaveProperty('anomalySlug');
    });

    it.each(ANOMALY_CATEGORIES)(
      'accepts the recovery from a %s',
      (category) => {
        const input = CultivationLogEntryMother.input({
          type: 'recovery',
          scope: 'bed'
        });

        const entry = CultivationLogEntry.record({
          id: randomCultivationLogEntryId(),
          userId: randomUserId(),
          bedId: createBedId(input.bedId ?? ''),
          reported: ReportedWork.create(input, NOW),
          anomalyCategory: category,
          recordedAt: NOW
        });

        expect(entry.details).toEqual({
          anomalySlug: CultivationLogEntryMother.ANOMALY_SLUG
        });
      }
    );
  });
});
