import {
  ANOMALY_CATEGORIES,
  type AnomalyCategory
} from '../../../../../../src/Contexts/Agro/Anomalies/domain/entities/types/AnomalyCategory.js';
import {
  createBedId,
  randomBedId
} from '../../../../../../src/Contexts/Agro/Beds/domain/BedId.js';
import { randomCultivationLogEntryId } from '../../../../../../src/Contexts/Agro/CultivationLogs/domain/CultivationLogEntryId.js';
import {
  type AutomaticWork,
  CultivationLogEntry,
  type RecordedWork
} from '../../../../../../src/Contexts/Agro/CultivationLogs/domain/entities/CultivationLogEntry.js';
import type {
  CropSnapshot,
  CultivationLogType,
  TransplantDetails
} from '../../../../../../src/Contexts/Agro/CultivationLogs/domain/entities/types/index.js';
import {
  LOG_NOTES_MAX_LENGTH,
  ReportedWork
} from '../../../../../../src/Contexts/Agro/CultivationLogs/domain/value-objects/ReportedWork.js';
import { randomLocationId } from '../../../../../../src/Contexts/Agro/Locations/domain/LocationId.js';
import type { GardenReach } from '../../../../../../src/Contexts/Agro/LocationSharing/domain/GardenReach.js';
import { randomPlantInstanceId } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/PlantInstanceId.js';
import { randomPlantId } from '../../../../../../src/Contexts/Agro/Plants/domain/PlantId.js';
import { randomUserId } from '../../../../../../src/Contexts/Auth/domain/UserId.js';
import { AggregateRoot } from '../../../../../../src/Contexts/shared/domain/entities/AggregateRoot.js';
import { CalendarDate } from '../../../../../../src/shared/domain/value-objects/CalendarDate.js';
import { domainErrorFields } from '../../../../../shared/domain/errors/domainErrorFields.js';
import { PlantInstanceMother } from '../../../PlantInstances/domain/mothers/PlantInstanceMother.js';
import {
  CultivationLogEntryMother,
  type EntryKind
} from '../mothers/CultivationLogEntryMother.js';
import { LoggedCropMother } from '../mothers/LoggedCropMother.js';

const NOW = new Date('2026-12-10T18:20:00.000Z');
const BED_WATERING = { type: 'watering', scope: 'bed' } as const;
const CROPS_WATERING = { type: 'watering', scope: 'crops' } as const;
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
      ['an unknown type', { ...bedEntry, type: 'grafting' }, 'type'],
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

  describe('the work that only the application writes', () => {
    const scopesOfOtherWork = CultivationLogEntryMother.AUTOMATIC_KINDS.flatMap(
      ({ type }) =>
        (['bed', 'instance'] as const).map((scope) => ({ type, scope }))
    );

    it.each(scopesOfOtherWork)(
      'refuses a stored $type with scope $scope',
      ({ type, scope }) => {
        const stored = {
          ...CultivationLogEntryMother.primitives({ type: 'watering', scope }),
          type,
          details: CultivationLogEntryMother.detailsOf(type)
        };

        expect(
          domainErrorFields(() => CultivationLogEntry.fromPrimitives(stored))
        ).toEqual(['scope']);
      }
    );

    it.each(CultivationLogEntryMother.AUTOMATIC_KINDS)(
      'refuses a $type that a person reports',
      ({ type }) => {
        const input = CultivationLogEntryMother.input(CROPS_WATERING, {
          type,
          details: CultivationLogEntryMother.detailsOf(type)
        });

        expect(
          domainErrorFields(() => ReportedWork.create(input, NOW))
        ).toEqual(['type']);
      }
    );
  });

  describe('the crops that an entry names', () => {
    it('are the set, its one crop, or none for a whole bed', () => {
      const set = CultivationLogEntryMother.forCrops();
      const single = CultivationLogEntryMother.forCrop();

      expect(set.namedCropIds).toEqual(set.toPrimitives().plantInstanceIds);
      expect(set.namedCropIds).toHaveLength(2);
      expect(single.namedCropIds).toEqual([single.plantInstanceId]);
      expect(CultivationLogEntryMother.forBed().namedCropIds).toBeUndefined();
    });

    it('stay as they were when the list handed out is changed', () => {
      const plantInstanceIds = [
        randomPlantInstanceId(),
        randomPlantInstanceId()
      ];
      const entry = CultivationLogEntryMother.forCrops({ plantInstanceIds });

      entry.toPrimitives().plantInstanceIds?.pop();

      expect(entry.namedCropIds).toEqual(plantInstanceIds);
    });

    it('are kept as a list only for a set', () => {
      expect(
        CultivationLogEntryMother.forCrop().toPrimitives()
      ).not.toHaveProperty('plantInstanceIds');
      expect(
        CultivationLogEntryMother.forCrops().toPrimitives()
      ).not.toHaveProperty('plantInstanceId');
    });
  });

  describe('the trace of an entry', () => {
    it('keeps the author, the location that a crop left and the version', () => {
      const stored = CultivationLogEntryMother.betweenLocations({
        recordedBy: 'deleted-account-holder',
        version: 1
      }).toPrimitives();

      const entry = CultivationLogEntry.fromPrimitives(stored);

      expect(entry.toPrimitives()).toStrictEqual(stored);
      expect(entry.recordedBy).toBe('deleted-account-holder');
      expect(entry.originLocationId).toBe(stored.originLocationId);
      expect(entry.originLocationName).toBe(stored.originLocationName);
      expect(entry.version).toBe(1);
    });

    it('names no author for an old entry and reads it as the first version', () => {
      const entry = CultivationLogEntryMother.withoutOptionalFields();

      expect(entry.recordedBy).toBeUndefined();
      expect(entry.version).toBe(0);
    });
  });

  describe('what a reader sees of an entry', () => {
    const elsewhere = randomLocationId();
    const move = CultivationLogEntryMother.betweenLocations({ version: 1 });
    const {
      bedName,
      locationId = null,
      locationName,
      originBedName,
      originLocationId = '',
      originLocationName,
      notes,
      details,
      version: _version,
      ...common
    } = move.toPrimitives();
    const beds = details as TransplantDetails;

    const editorOf = (
      ownerId: string,
      ...locationIds: (string | null)[]
    ): GardenReach => ({
      ownerId: randomUserId(),
      shared: [{ ownerId, locationIds: locationIds.map((id) => id ?? '') }]
    });

    it('shows everything to the owner', () => {
      expect(move.seenFrom({ ownerId: move.userId, shared: [] })).toStrictEqual(
        {
          kind: 'complete',
          fields: move.toPrimitives()
        }
      );
    });

    it('shows everything of work that moved no crop to an editor of its location', () => {
      const entry = CultivationLogEntryMother.forCrop({ locationId });

      expect(
        entry.seenFrom(editorOf(entry.userId, elsewhere, locationId))
      ).toStrictEqual({ kind: 'complete', fields: entry.toPrimitives() });
    });

    it('shows the whole set of crops to an editor of its location', () => {
      const entry = CultivationLogEntryMother.forCrops({ locationId });

      expect(entry.seenFrom(editorOf(entry.userId, locationId))).toStrictEqual({
        kind: 'complete',
        fields: entry.toPrimitives()
      });
    });

    it('shows everything of a transplant to an editor of both locations', () => {
      expect(
        move.seenFrom(editorOf(move.userId, originLocationId, locationId))
      ).toStrictEqual({ kind: 'complete', fields: move.toPrimitives() });
    });

    it('shows only the arrival to an editor of the destination', () => {
      expect(move.seenFrom(editorOf(move.userId, locationId))).toStrictEqual({
        kind: 'arrival',
        fields: {
          ...common,
          bedName,
          locationId,
          locationName,
          notes,
          details: { toBedId: beds.toBedId }
        }
      });
    });

    it('shows only the arrival when the entry states no origin', () => {
      const old = CultivationLogEntryMother.of(
        { type: 'transplant', scope: 'instance' },
        { locationId }
      );

      expect(old.seenFrom(editorOf(old.userId, locationId))?.kind).toBe(
        'arrival'
      );
    });

    it('shows only the departure, from its origin, to an editor of the origin', () => {
      expect(
        move.seenFrom(editorOf(move.userId, originLocationId))
      ).toStrictEqual({
        kind: 'departure',
        fields: {
          ...common,
          bedId: beds.fromBedId,
          bedName: originBedName,
          locationId: originLocationId,
          locationName: originLocationName,
          details: { fromBedId: beds.fromBedId }
        }
      });
    });

    it('shows the departure also when the destination has no location', () => {
      const {
        locationId: _locationId,
        locationName: _name,
        ...stored
      } = move.toPrimitives();
      const entry = CultivationLogEntry.fromPrimitives(stored);

      expect(
        entry.seenFrom(editorOf(entry.userId, originLocationId))?.kind
      ).toBe('departure');
    });

    it.each([
      ['a pricking out', CultivationLogEntryMother.prickingOut()],
      [
        'a transplant of a set of crops',
        CultivationLogEntryMother.betweenLocations({
          plantInstanceIds: [randomPlantInstanceId(), randomPlantInstanceId()]
        })
      ]
    ])(
      'shows %s complete, as an arrival or as a departure',
      (_label, entry) => {
        const { userId, namedCropIds } = entry;
        const origin = entry.originLocationId ?? '';
        const { fromBedId, toBedId } = entry.details as TransplantDetails;

        expect(
          entry.seenFrom(editorOf(userId, origin, entry.locationId))
        ).toStrictEqual({ kind: 'complete', fields: entry.toPrimitives() });
        expect(
          entry.seenFrom(editorOf(userId, entry.locationId))
        ).toMatchObject({
          kind: 'arrival',
          fields: {
            bedId: toBedId,
            plantInstanceIds: namedCropIds,
            details: { toBedId }
          }
        });
        expect(entry.seenFrom(editorOf(userId, origin))).toMatchObject({
          kind: 'departure',
          fields: {
            bedId: fromBedId,
            plantInstanceIds: namedCropIds,
            details: { fromBedId }
          }
        });
      }
    );

    it.each<[string, () => GardenReach]>([
      ['someone with no access', () => editorOf(move.userId, elsewhere)],
      [
        'an editor whose access comes from another owner',
        () => editorOf(randomUserId(), originLocationId, locationId)
      ],
      ['the owner who asks only for shared places', () => ({ shared: [] })]
    ])('shows nothing to %s', (_label, reachOf) => {
      expect(move.seenFrom(reachOf())).toBeNull();
    });

    it.each(['departure', 'arrival'] as const)(
      'shows the %s of a handover complete to an editor of its location and to nobody else',
      (direction) => {
        const entry = CultivationLogEntryMother.handover(direction);
        const complete = { kind: 'complete', fields: entry.toPrimitives() };

        expect(
          entry.seenFrom({ ownerId: entry.userId, shared: [] })
        ).toStrictEqual(complete);
        expect(
          entry.seenFrom(editorOf(entry.userId, entry.locationId))
        ).toStrictEqual(complete);
        expect(entry.seenFrom(editorOf(entry.userId, elsewhere))).toBeNull();
        expect(
          entry.seenFrom(editorOf(randomUserId(), entry.locationId))
        ).toBeNull();
      }
    );

    it('shows an entry without a location only to its owner', () => {
      const entry = CultivationLogEntryMother.forBed({ locationId: null });

      expect(entry.seenFrom(editorOf(entry.userId, locationId))).toBeNull();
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
        { type: 'grafting', bedId: undefined },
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
        recordedBy: CultivationLogEntryMother.AUTHOR,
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

  describe('recording the work of a reminder', () => {
    it('keeps the same as work written by hand and announces nothing', () => {
      const given = CultivationLogEntryMother.input(BED_WATERING);
      const work: RecordedWork = {
        recordedBy: CultivationLogEntryMother.AUTHOR,
        id: randomCultivationLogEntryId(),
        userId: randomUserId(),
        bedId: createBedId(given.bedId ?? ''),
        reported: ReportedWork.create(given, NOW),
        recordedAt: NOW
      };

      const planned = CultivationLogEntry.recordPlanned(work);
      const byHand = CultivationLogEntry.record(work);

      expect(planned.toPrimitives()).toStrictEqual(byHand.toPrimitives());
      expect(planned.pullDomainEvents()).toEqual([]);
      expect(byHand.pullDomainEvents()).toHaveLength(1);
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
        recordedBy: CultivationLogEntryMother.AUTHOR,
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
        recordedBy: CultivationLogEntryMother.AUTHOR,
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
        recordedBy: CultivationLogEntryMother.AUTHOR,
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
        recordedBy: CultivationLogEntryMother.AUTHOR,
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

  describe('the work that another action writes', () => {
    const NURSERY = CultivationLogEntryMother.NURSERY;

    const written = (
      type: AutomaticWork['type'],
      count: number,
      nursery?: string
    ): CultivationLogEntry => {
      const plantId = randomPlantId();
      const bedChange = { fromBedId: randomBedId(), toBedId: randomBedId() };

      return CultivationLogEntry.recordAutomatic({
        id: randomCultivationLogEntryId(),
        userId: randomUserId(),
        type,
        bedId: createBedId(bedChange.toBedId),
        date: CalendarDate.parse(CultivationLogEntryMother.DEFAULT_DAY, 'date'),
        ...((type === 'transplant' || type === 'prickingOut') && { bedChange }),
        nursery,
        crops: Array.from({ length: count }, () => ({
          plantInstanceId: randomPlantInstanceId(),
          plantId
        })),
        recordedAt: NOW,
        recordedBy: CultivationLogEntryMother.AUTHOR
      });
    };

    const idsIn = (entry: CultivationLogEntry): string[] =>
      (entry.toPrimitives().cropsSnapshot ?? []).map(
        ({ plantInstanceId }) => plantInstanceId
      );

    it('names the only crop of a transplant', () => {
      const entry = written('transplant', 1);
      const fields = entry.toPrimitives();

      expect(fields).toMatchObject({
        scope: 'instance',
        plantInstanceId: idsIn(entry)[0]
      });
      expect(fields).not.toHaveProperty('plantInstanceIds');
    });

    it.each([
      ['transplant', 3],
      ['prickingOut', 1]
    ] as const)('names as a set the crops of a %s of %i', (type, count) => {
      const entry = written(type, count);
      const fields = entry.toPrimitives();

      expect(idsIn(entry)).toHaveLength(count);
      expect(fields).toMatchObject({
        scope: 'crops',
        plantInstanceIds: idsIn(entry)
      });
      expect(fields).not.toHaveProperty('plantInstanceId');
    });

    it.each([
      ['transplant', 1],
      ['transplant', 3],
      ['prickingOut', 1]
    ] as const)('announces once a %s of %i crops', (type, count) => {
      const entry = written(type, count);

      expect(entry.pullDomainEvents()).toMatchObject([
        {
          eventName: 'cultivation-log-entry.recorded',
          aggregateId: entry.id,
          payload: { type, bedId: entry.bedId }
        }
      ]);
    });

    it.each(['sowing', 'prickingOut'] as const)(
      'keeps everything else of a %s when its crops change, and announces nothing',
      (type) => {
        const entry = written(type, 3);
        const crops = entry.cropsSnapshot.slice(1);

        const changed = entry.withCrops(crops);

        expect(changed.toPrimitives()).toEqual({
          ...entry.toPrimitives(),
          cropsSnapshot: crops,
          plantInstanceIds: crops.map(({ plantInstanceId }) => plantInstanceId),
          version: 1
        });
        expect(changed.pullDomainEvents()).toEqual([]);
      }
    );

    it('names as a set the only crop of a planting, with its nursery', () => {
      const entry = written('seedlingPlanting', 1, NURSERY);

      expect(entry.toPrimitives()).toMatchObject({
        scope: 'crops',
        plantInstanceIds: idsIn(entry),
        details: { nursery: NURSERY }
      });
      expect(entry.nursery).toBe(NURSERY);
      expect(entry.pullDomainEvents()).toEqual([]);
    });

    it('holds no details for a planting without a nursery', () => {
      const entry = written('seedlingPlanting', 2);

      expect(entry.toPrimitives()).not.toHaveProperty('details');
      expect(entry.nursery).toBeUndefined();
    });

    it('keeps the day and the nursery of a planting when its crops change', () => {
      const entry = written('seedlingPlanting', 3, NURSERY);

      const changed = entry.withCrops(entry.cropsSnapshot.slice(1));

      expect(changed.toPrimitives()).toMatchObject({
        type: 'seedlingPlanting',
        date: CultivationLogEntryMother.DEFAULT_DAY,
        details: { nursery: NURSERY },
        plantInstanceIds: idsIn(entry).slice(1),
        version: 1
      });
    });

    it.each(['sowing', 'thinning', 'seedlingPlanting'] as const)(
      'announces nothing for a %s',
      (type) => {
        expect(written(type, 2).pullDomainEvents()).toEqual([]);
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
        recordedBy: CultivationLogEntryMother.AUTHOR,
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

    it('names the bed and no crop when the work was done on a set', () => {
      const entry = recorded({ type: 'watering', scope: 'crops' });

      expect(entry.pullDomainEvents()[0]?.payload).toStrictEqual({
        cultivationLogEntryId: entry.id,
        ownerId: entry.userId,
        bedId: entry.bedId,
        type: 'watering',
        date: entry.date.toString()
      });
    });

    it.each(CultivationLogEntryMother.REPORTABLE_KINDS)(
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
        recordedBy: CultivationLogEntryMother.AUTHOR,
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

  describe('a handover', () => {
    const bedId = randomBedId();
    const handover = {
      id: randomCultivationLogEntryId(),
      userId: randomUserId(),
      bedId,
      target: { scope: 'bed', bedId },
      date: CalendarDate.parse('2026-05-12', 'date'),
      direction: 'departure',
      recordedAt: NOW,
      recordedBy: CultivationLogEntryMother.AUTHOR,
      bedName: 'Large pot',
      cropsSnapshot: []
    } as const;

    it('is recorded without an announcement', () => {
      const entry = CultivationLogEntry.recordHandover(handover);

      expect(entry.toPrimitives()).toStrictEqual({
        id: handover.id,
        userId: handover.userId,
        scope: 'bed',
        bedId,
        type: 'handover',
        date: '2026-05-12',
        details: { direction: 'departure' },
        recordedAt: NOW,
        bedName: 'Large pot',
        cropsSnapshot: [],
        recordedBy: CultivationLogEntryMother.AUTHOR
      });
      expect(entry.pullDomainEvents()).toEqual([]);
    });

    it('is recorded for one crop', () => {
      const plantInstanceId = randomPlantInstanceId();

      const entry = CultivationLogEntry.recordHandover({
        ...handover,
        target: { scope: 'instance', plantInstanceId }
      });

      expect(entry.plantInstanceId).toBe(plantInstanceId);
      expect(entry.bedId).toBe(bedId);
    });

    it.each(['bed', 'instance'] as const)(
      'cannot be reported by a person with the scope %s',
      (scope) => {
        const input = CultivationLogEntryMother.input({
          type: 'handover',
          scope
        });

        expect(
          domainErrorFields(() => ReportedWork.create(input, NOW))
        ).toEqual(['type']);
      }
    );

    it('is refused when it is stored with a plant', () => {
      expect(
        domainErrorFields(() =>
          CultivationLogEntryMother.handover('arrival', {
            plantId: randomPlantId()
          })
        )
      ).toEqual(['plantId']);
    });
  });

  describe('work that takes no species', () => {
    const kindsThatRefuseASpecies =
      CultivationLogEntryMother.REPORTABLE_KINDS.filter(
        ({ scope, type }) =>
          scope !== 'bed' || !['harvest', 'pruning'].includes(type)
      );
    const record = (
      kind: (typeof kindsThatRefuseASpecies)[number],
      overrides: Parameters<typeof CultivationLogEntryMother.input>[1] = {}
    ): CultivationLogEntry =>
      CultivationLogEntry.record({
        recordedBy: CultivationLogEntryMother.AUTHOR,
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

  describe('checking the crops of a set', () => {
    const bedId = randomBedId();
    const tomatoes = randomPlantId();
    const MOVE_DAY = '2026-12-01';

    const reportedOn = (
      type: CultivationLogType,
      date = CultivationLogEntryMother.DEFAULT_DAY
    ): ReportedWork =>
      ReportedWork.create(
        CultivationLogEntryMother.input(
          { type, scope: 'crops' },
          { bedId, date }
        ),
        NOW
      );
    const here = (plantId = tomatoes) =>
      LoggedCropMother.create({ plantId, bedOn: () => bedId });
    const elsewhere = () => LoggedCropMother.create();

    it('refuses together the crops that were in another bed or in none', () => {
      expect(
        domainErrorFields(() =>
          reportedOn('watering').assertDoneOn(
            [here(), elsewhere(), here(), LoggedCropMother.inNoBed()],
            bedId
          )
        )
      ).toEqual(['plantInstanceIds.1', 'plantInstanceIds.3']);
    });

    it.each([
      ['2026-11-30', ['plantInstanceIds.0']],
      [MOVE_DAY, []],
      ['2026-12-02', []]
    ])(
      'counts a crop in the bed where it arrives from the day of its move: on %s',
      (date, refused) => {
        const moved = PlantInstanceMother.withTransplants(
          [randomBedId(), bedId],
          [MOVE_DAY]
        );
        const check = (): void =>
          reportedOn('watering', date).assertDoneOn([moved], bedId);

        if (refused.length === 0) expect(check).not.toThrow();
        else expect(domainErrorFields(check)).toEqual(refused);
      }
    );

    it('refuses a harvest of several species', () => {
      expect(
        domainErrorFields(() =>
          reportedOn('harvest').assertDoneOn(
            [here(), here(randomPlantId())],
            bedId
          )
        )
      ).toEqual(['plantInstanceIds']);
    });

    it('accepts a harvest of one species', () => {
      expect(() =>
        reportedOn('harvest').assertDoneOn([here(), here()], bedId)
      ).not.toThrow();
    });

    it('looks at the bed before the species of a harvest', () => {
      expect(
        domainErrorFields(() =>
          reportedOn('harvest').assertDoneOn([here(), elsewhere()], bedId)
        )
      ).toEqual(['plantInstanceIds.1']);
    });

    it.each([
      'watering',
      'fertilization',
      'pruning',
      'treatment',
      'recovery'
    ] as const)('accepts a %s of several species', (type) => {
      expect(() =>
        reportedOn(type).assertDoneOn([here(), here(randomPlantId())], bedId)
      ).not.toThrow();
    });

    it('refuses a transplant, whatever the number of crops', () => {
      for (const ids of [1, 2]) {
        expect(
          domainErrorFields(() =>
            ReportedWork.create(
              CultivationLogEntryMother.input(CROP_TRANSPLANT, {
                scope: 'crops',
                bedId,
                plantInstanceId: undefined,
                plantInstanceIds: Array.from({ length: ids }, () =>
                  randomPlantInstanceId()
                )
              }),
              NOW
            )
          )
        ).toEqual(['scope']);
      }
    });
  });

  describe('recording work that names an anomaly', () => {
    const treat = (
      target: string,
      anomalyCategory?: AnomalyCategory,
      write: 'record' | 'recordPlanned' = 'record'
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

      return CultivationLogEntry[write]({
        recordedBy: CultivationLogEntryMother.AUTHOR,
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

    it('refuses in the same way the work of a reminder', () => {
      expect(
        domainErrorFields(() => treat('fungus', 'pest', 'recordPlanned'))
      ).toEqual(['details.target']);
    });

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
          recordedBy: CultivationLogEntryMother.AUTHOR,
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
