import { randomBedId } from '../../../../../../src/Contexts/Agro/Beds/domain/BedId.js';
import type { CultivationLogEntry } from '../../../../../../src/Contexts/Agro/CultivationLogs/domain/entities/CultivationLogEntry.js';
import type { CropSnapshot } from '../../../../../../src/Contexts/Agro/CultivationLogs/domain/entities/types/index.js';
import {
  sowingChanges,
  type SowingChanges
} from '../../../../../../src/Contexts/Agro/CultivationLogs/domain/services/sowingChanges.js';
import type {
  CropSowing,
  CropSowingChange
} from '../../../../../../src/Contexts/Agro/PlantInstances/domain/entities/types/index.js';
import {
  createPlantInstanceId,
  randomPlantInstanceId
} from '../../../../../../src/Contexts/Agro/PlantInstances/domain/PlantInstanceId.js';
import {
  createPlantId,
  randomPlantId
} from '../../../../../../src/Contexts/Agro/Plants/domain/PlantId.js';
import { CalendarDate } from '../../../../../../src/shared/domain/value-objects/CalendarDate.js';
import {
  CultivationLogEntryMother,
  type EntryOverrides
} from '../mothers/CultivationLogEntryMother.js';

const MONDAY = '2026-12-07';
const TUESDAY = '2026-12-08';
const ANA = 'ana';
const LUIS = 'luis';

const carrot = randomPlantId();
const radish = randomPlantId();
const bedId = randomBedId();

const cropsOf = (count: number, plantId = carrot): CropSnapshot[] =>
  Array.from({ length: count }, () => ({
    plantInstanceId: randomPlantInstanceId(),
    plantId
  }));

const on = (day: string, bed = bedId): CropSowing => ({
  bedId: bed,
  sownAt: CalendarDate.parse(day, 'sownAt')
});

const sowingOf = (
  cropsSnapshot: CropSnapshot[],
  overrides: EntryOverrides = {}
): CultivationLogEntry =>
  CultivationLogEntryMother.sowing({
    bedId,
    date: MONDAY,
    recordedBy: ANA,
    cropsSnapshot,
    ...overrides
  });

const from = (
  before: CropSowing | undefined,
  after: CropSowing | undefined
) => ({
  of: (crops: readonly CropSnapshot[]): CropSowingChange[] =>
    crops.map(({ plantInstanceId, plantId }) => ({
      cropId: createPlantInstanceId(plantInstanceId),
      plantId: createPlantId(plantId),
      before,
      after
    }))
});

const confirmed = (crops: readonly CropSnapshot[], sowing = on(MONDAY)) =>
  from(undefined, sowing).of(crops);

const created = (
  crops: readonly CropSnapshot[],
  { sowing = on(MONDAY), recordedBy = ANA } = {}
) => ({ ...sowing, recordedBy, crops });

const summary = ({ created: news, changed, deleted }: SowingChanges) => ({
  created: news,
  changed: changed.map((entry) => entry.toPrimitives()),
  deleted: deleted.map(({ id }) => id)
});

const withCrops = (
  entry: CultivationLogEntry,
  cropsSnapshot: readonly CropSnapshot[]
) => ({
  ...entry.toPrimitives(),
  cropsSnapshot,
  plantInstanceIds: cropsSnapshot.map(({ plantInstanceId }) => plantInstanceId),
  version: (entry.toPrimitives().version ?? 0) + 1
});

describe('sowingChanges', () => {
  describe('what a gardener sees in the log', () => {
    it('writes one sowing for carrots and radishes sown together', () => {
      const crops = [...cropsOf(2), ...cropsOf(2, radish)];

      expect(summary(sowingChanges([], confirmed(crops), ANA))).toEqual({
        created: [created(crops)],
        changed: [],
        deleted: []
      });
    });

    it('adds a crop to the sowing that already names its species', () => {
      const sown = cropsOf(2);
      const [late] = [cropsOf(1)];
      const sowing = sowingOf(sown);

      expect(summary(sowingChanges([sowing], confirmed(late), ANA))).toEqual({
        created: [],
        changed: [withCrops(sowing, [...sown, ...late])],
        deleted: []
      });
    });

    it('writes another sowing for a species that none names', () => {
      const radishes = cropsOf(2, radish);

      expect(
        summary(sowingChanges([sowingOf(cropsOf(2))], confirmed(radishes), ANA))
      ).toEqual({ created: [created(radishes)], changed: [], deleted: [] });
    });

    it('keeps the sowings of two people apart', () => {
      const crops = cropsOf(1);

      expect(
        summary(sowingChanges([sowingOf(cropsOf(2))], confirmed(crops), LUIS))
      ).toEqual({
        created: [created(crops, { recordedBy: LUIS })],
        changed: [],
        deleted: []
      });
    });

    it('keeps the sowings of two beds and two days apart', () => {
      const [here, there, later] = [cropsOf(1), cropsOf(1), cropsOf(1)];
      const otherBed = randomBedId();

      expect(
        sowingChanges(
          [sowingOf(cropsOf(1), { date: '2026-12-01' })],
          [
            ...confirmed(here),
            ...confirmed(there, on(MONDAY, otherBed)),
            ...confirmed(later, on(TUESDAY))
          ],
          ANA
        )
      ).toEqual({
        created: [
          created(here),
          created(there, { sowing: on(MONDAY, otherBed) }),
          created(later, { sowing: on(TUESDAY) })
        ],
        changed: [],
        deleted: []
      });
    });
  });

  describe('the entry that a crop joins', () => {
    it('is the first one recorded, and then the one with the lower id', () => {
      const crops = cropsOf(1);
      const early = new Date('2026-12-07T08:00:00.000Z');
      const late = sowingOf(cropsOf(1), {
        recordedAt: new Date('2026-12-07T09:00:00.000Z')
      });
      const [first, second] = [
        sowingOf(cropsOf(1), { recordedAt: early }),
        sowingOf(cropsOf(1), { recordedAt: early })
      ].toSorted((one, other) => one.id.localeCompare(other.id));

      const { changed } = sowingChanges(
        [late, second, first].filter((entry) => entry !== undefined),
        confirmed(crops),
        ANA
      );

      expect(changed.map(({ id }) => id)).toEqual([first?.id]);
    });

    it('takes no more than a thousand crops, and the rest go to new ones', () => {
      const almostFull = sowingOf(cropsOf(999));
      const crops = cropsOf(1002);

      const changes = sowingChanges([almostFull], confirmed(crops), ANA);

      expect(
        changes.changed.map((entry) => entry.cropsSnapshot.length)
      ).toEqual([1000]);
      expect(changes.created).toEqual([
        created(crops.slice(1, 1001)),
        created(crops.slice(1001))
      ]);
    });

    it('does not take a species whose last crop leaves in the same request', () => {
      const [leaving, staying] = [cropsOf(1), cropsOf(1, radish)];
      const joining = cropsOf(1);

      const changes = sowingChanges(
        [sowingOf([...leaving, ...staying])],
        [...confirmed(joining), ...from(on(MONDAY), undefined).of(leaving)],
        ANA
      );

      expect(changes.created).toEqual([created(joining)]);
      expect(changes.changed.map((entry) => entry.cropsSnapshot)).toEqual([
        staying
      ]);
    });
  });

  describe('a correction', () => {
    it('of the day keeps the author of the entry that the crop leaves', () => {
      const [moved, kept] = [cropsOf(1), cropsOf(1)];
      const sowing = sowingOf([...moved, ...kept]);

      expect(
        summary(
          sowingChanges([sowing], from(on(MONDAY), on(TUESDAY)).of(moved), LUIS)
        )
      ).toEqual({
        created: [created(moved, { sowing: on(TUESDAY), recordedBy: ANA })],
        changed: [withCrops(sowing, kept)],
        deleted: []
      });
    });

    it('of the crops of two authors to one day gives a sowing to each author', () => {
      const [ofAna, ofLuis] = [cropsOf(1), cropsOf(1)];
      const sowings = [sowingOf(ofAna), sowingOf(ofLuis, { recordedBy: LUIS })];

      const changes = summary(
        sowingChanges(
          sowings,
          from(on(MONDAY), on(TUESDAY)).of([...ofAna, ...ofLuis]),
          ANA
        )
      );

      expect(changes.created).toEqual([
        created(ofAna, { sowing: on(TUESDAY) }),
        created(ofLuis, { sowing: on(TUESDAY), recordedBy: LUIS })
      ]);
      expect(changes.deleted.toSorted((a, b) => a.localeCompare(b))).toEqual(
        sowings.map(({ id }) => id).toSorted((a, b) => a.localeCompare(b))
      );
    });

    it('that takes one crop out and another one in changes the entry once', () => {
      const [leaving, staying, joining] = [cropsOf(1), cropsOf(1), cropsOf(1)];
      const sowing = sowingOf([...leaving, ...staying], { version: 3 });

      expect(
        summary(
          sowingChanges(
            [sowing],
            [
              ...from(on(MONDAY), undefined).of(leaving),
              ...from(on(TUESDAY), on(MONDAY)).of(joining)
            ],
            ANA
          )
        )
      ).toEqual({
        created: [],
        changed: [withCrops(sowing, [...staying, ...joining])],
        deleted: []
      });
    });

    it('that takes the last crop out deletes the entry', () => {
      const crops = cropsOf(2);
      const sowing = sowingOf(crops);

      expect(
        summary(
          sowingChanges([sowing], from(on(MONDAY), undefined).of(crops), LUIS)
        )
      ).toEqual({ created: [], changed: [], deleted: [sowing.id] });
    });

    it('that repeats the sowing changes nothing, whoever sends it', () => {
      const crops = cropsOf(2);

      expect(
        summary(
          sowingChanges(
            [sowingOf(crops)],
            from(on(MONDAY), on(MONDAY)).of(crops),
            LUIS
          )
        )
      ).toEqual({ created: [], changed: [], deleted: [] });
    });

    it('of a confirmed crop that no entry names gives it one of whoever acts', () => {
      const crops = cropsOf(1);

      expect(
        sowingChanges([], from(on(MONDAY), on(TUESDAY)).of(crops), LUIS).created
      ).toEqual([created(crops, { sowing: on(TUESDAY), recordedBy: LUIS })]);
    });
  });
});
