import {
  type BedId,
  randomBedId
} from '../../../../../../src/Contexts/Agro/Beds/domain/BedId.js';
import type { CultivationLogEntry } from '../../../../../../src/Contexts/Agro/CultivationLogs/domain/entities/CultivationLogEntry.js';
import type { CropSnapshot } from '../../../../../../src/Contexts/Agro/CultivationLogs/domain/entities/types/index.js';
import {
  cropStartChanges,
  type CropStartChanges
} from '../../../../../../src/Contexts/Agro/CultivationLogs/domain/services/cropStartChanges.js';
import type {
  CropStart,
  CropStartChange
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

const on = (day: string, bed = bedId): CropStart => ({
  type: 'sowing',
  bedId: bed,
  day: CalendarDate.parse(day, 'sownAt')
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

const from = (before: CropStart | undefined, after: CropStart | undefined) => ({
  of: (crops: readonly CropSnapshot[]): CropStartChange[] =>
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

const summary = ({ created: news, changed, deleted }: CropStartChanges) => ({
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

describe('cropStartChanges', () => {
  describe('what a gardener sees in the log', () => {
    it('writes one sowing for carrots and radishes sown together', () => {
      const crops = [...cropsOf(2), ...cropsOf(2, radish)];

      expect(summary(cropStartChanges([], confirmed(crops), ANA))).toEqual({
        created: [created(crops)],
        changed: [],
        deleted: []
      });
    });

    it('adds a crop to the sowing that already names its species', () => {
      const sown = cropsOf(2);
      const [late] = [cropsOf(1)];
      const sowing = sowingOf(sown);

      expect(summary(cropStartChanges([sowing], confirmed(late), ANA))).toEqual(
        {
          created: [],
          changed: [withCrops(sowing, [...sown, ...late])],
          deleted: []
        }
      );
    });

    it('writes another sowing for a species that none names', () => {
      const radishes = cropsOf(2, radish);

      expect(
        summary(
          cropStartChanges([sowingOf(cropsOf(2))], confirmed(radishes), ANA)
        )
      ).toEqual({ created: [created(radishes)], changed: [], deleted: [] });
    });

    it('keeps the sowings of two people apart', () => {
      const crops = cropsOf(1);

      expect(
        summary(
          cropStartChanges([sowingOf(cropsOf(2))], confirmed(crops), LUIS)
        )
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
        cropStartChanges(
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

      const { changed } = cropStartChanges(
        [late, second, first].filter((entry) => entry !== undefined),
        confirmed(crops),
        ANA
      );

      expect(changed.map(({ id }) => id)).toEqual([first?.id]);
    });

    it('takes no more than a thousand crops, and the rest go to new ones', () => {
      const almostFull = sowingOf(cropsOf(999));
      const crops = cropsOf(1002);

      const changes = cropStartChanges([almostFull], confirmed(crops), ANA);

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

      const changes = cropStartChanges(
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
          cropStartChanges(
            [sowing],
            from(on(MONDAY), on(TUESDAY)).of(moved),
            LUIS
          )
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
        cropStartChanges(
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
          cropStartChanges(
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
          cropStartChanges(
            [sowing],
            from(on(MONDAY), undefined).of(crops),
            LUIS
          )
        )
      ).toEqual({ created: [], changed: [], deleted: [sowing.id] });
    });

    it('that repeats the sowing changes nothing, whoever sends it', () => {
      const crops = cropsOf(2);

      expect(
        summary(
          cropStartChanges(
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
        cropStartChanges([], from(on(MONDAY), on(TUESDAY)).of(crops), LUIS)
          .created
      ).toEqual([created(crops, { sowing: on(TUESDAY), recordedBy: LUIS })]);
    });
  });

  describe('plantings of bought seedlings', () => {
    const NURSERY = 'Vivero del barrio';
    const strawberry = randomPlantId();
    const lettuce = randomPlantId();
    const planted = (
      day = MONDAY,
      { nursery, bed = bedId }: { nursery?: string; bed?: BedId } = {}
    ): CropStart => ({
      type: 'seedlingPlanting',
      bedId: bed,
      day: CalendarDate.parse(day, 'plantedAt'),
      ...(nursery !== undefined && { nursery })
    });
    const plantingOf = (
      cropsSnapshot: CropSnapshot[],
      overrides: EntryOverrides & { nursery?: string } = {}
    ): CultivationLogEntry =>
      CultivationLogEntryMother.seedlingPlanting({
        bedId,
        date: MONDAY,
        recordedBy: ANA,
        cropsSnapshot,
        ...overrides
      });
    const savedAgain = (crops: readonly CropSnapshot[], start = planted()) =>
      from(start, start).of(crops);
    const NOTHING = { created: [], changed: [], deleted: [] };

    it('writes one entry for each species planted together', () => {
      const strawberries = cropsOf(3, strawberry);
      const lettuces = cropsOf(2, lettuce);

      expect(
        summary(
          cropStartChanges(
            [],
            confirmed([...strawberries, ...lettuces], planted()),
            ANA
          )
        )
      ).toEqual({
        ...NOTHING,
        created: [
          created(strawberries, { sowing: planted() }),
          created(lettuces, { sowing: planted() })
        ]
      });
    });

    it.each([undefined, NURSERY])(
      'adds a crop to the entry of its species, place and nursery (%s)',
      (nursery) => {
        const [first, late] = [cropsOf(2, strawberry), cropsOf(1, strawberry)];
        const named = nursery === undefined ? {} : { nursery };
        const planting = plantingOf(first, named);

        expect(
          summary(
            cropStartChanges(
              [planting],
              confirmed(late, planted(MONDAY, named)),
              ANA
            )
          )
        ).toEqual({
          ...NOTHING,
          changed: [withCrops(planting, [...first, ...late])]
        });
      }
    );

    it.each([
      ['person', planted(), LUIS],
      ['day', planted(TUESDAY), ANA],
      ['bed', planted(MONDAY, { bed: randomBedId() }), ANA],
      ['nursery', planted(MONDAY, { nursery: NURSERY }), ANA]
    ])('writes another entry for another %s', (_case, start, actor) => {
      const late = cropsOf(1, strawberry);

      expect(
        summary(
          cropStartChanges(
            [plantingOf(cropsOf(2, strawberry))],
            confirmed(late, start),
            actor
          )
        )
      ).toEqual({
        ...NOTHING,
        created: [created(late, { sowing: start, recordedBy: actor })]
      });
    });

    it('writes one entry for each named nursery', () => {
      const [known, other] = [cropsOf(1, strawberry), cropsOf(1, strawberry)];
      const fromNursery = planted(MONDAY, { nursery: NURSERY });
      const fromMarket = planted(MONDAY, { nursery: 'Mercado' });

      expect(
        summary(
          cropStartChanges(
            [],
            [...confirmed(known, fromNursery), ...confirmed(other, fromMarket)],
            ANA
          )
        )
      ).toEqual({
        ...NOTHING,
        created: [
          created(known, { sowing: fromNursery }),
          created(other, { sowing: fromMarket })
        ]
      });
    });

    it.each([1, 3])(
      'changes nothing when another person saves again a crop of an entry of %i',
      (count) => {
        const crops = cropsOf(count, strawberry);

        expect(
          summary(
            cropStartChanges(
              [plantingOf(crops)],
              savedAgain(crops.slice(0, 1)),
              LUIS
            )
          )
        ).toEqual(NOTHING);
      }
    );

    it('gives a crop that no entry names the one of whoever saves it again', () => {
      const [named, missing] = [cropsOf(1, strawberry), cropsOf(1, strawberry)];
      const planting = plantingOf(named);

      expect(
        summary(cropStartChanges([planting], savedAgain(missing), ANA))
      ).toEqual({
        ...NOTHING,
        changed: [withCrops(planting, [...named, ...missing])]
      });
      expect(
        summary(cropStartChanges([planting], savedAgain(missing), LUIS))
      ).toEqual({
        ...NOTHING,
        created: [created(missing, { sowing: planted(), recordedBy: LUIS })]
      });
    });

    it.each([
      ['day', TUESDAY, {}],
      ['nursery', MONDAY, { nursery: NURSERY }]
    ])(
      'moves a crop to the entry of its new %s and keeps the author',
      (_case, date, named) => {
        const [moved, kept, there] = [
          cropsOf(1, strawberry),
          cropsOf(1, strawberry),
          cropsOf(1, strawberry)
        ];
        const source = plantingOf([...moved, ...kept]);
        const target = plantingOf(there, { date, ...named });

        const changes = summary(
          cropStartChanges(
            [source, target],
            from(planted(), planted(date, named)).of(moved),
            LUIS
          )
        );

        expect(changes).toMatchObject({ created: [], deleted: [] });
        expect(changes.changed).toHaveLength(2);
        expect(changes.changed).toEqual(
          expect.arrayContaining([
            withCrops(source, kept),
            withCrops(target, [...there, ...moved])
          ])
        );
      }
    );

    it('keeps the author of the former entry in a new one', () => {
      const [moved, kept] = [cropsOf(1, strawberry), cropsOf(1, strawberry)];

      expect(
        cropStartChanges(
          [plantingOf([...moved, ...kept])],
          from(planted(), planted(TUESDAY)).of(moved),
          LUIS
        ).created
      ).toEqual([created(moved, { sowing: planted(TUESDAY) })]);
    });

    it('takes a crop out of its sowing and plants it in the name of who says so', () => {
      const [moved, kept] = [cropsOf(1), cropsOf(1)];
      const sowing = sowingOf([...moved, ...kept]);

      expect(
        summary(
          cropStartChanges(
            [sowing],
            from(on(MONDAY), planted()).of(moved),
            LUIS
          )
        )
      ).toEqual({
        ...NOTHING,
        created: [created(moved, { sowing: planted(), recordedBy: LUIS })],
        changed: [withCrops(sowing, kept)]
      });
    });

    it('takes a crop out of its planting and sows it in the name of who says so', () => {
      const crops = cropsOf(1);
      const planting = plantingOf(crops);

      expect(
        summary(
          cropStartChanges(
            [planting],
            from(planted(), on(MONDAY)).of(crops),
            LUIS
          )
        )
      ).toEqual({
        ...NOTHING,
        created: [created(crops, { recordedBy: LUIS })],
        deleted: [planting.id]
      });
    });

    it('deletes the entry that its last crop leaves', () => {
      const crops = cropsOf(1, strawberry);
      const planting = plantingOf(crops);

      expect(
        summary(
          cropStartChanges(
            [planting],
            from(planted(), undefined).of(crops),
            ANA
          )
        )
      ).toEqual({ ...NOTHING, deleted: [planting.id] });
    });

    it('splits more than a thousand crops of one species', () => {
      const crops = cropsOf(1001, strawberry);

      expect(
        cropStartChanges([], confirmed(crops, planted()), ANA).created
      ).toEqual([
        created(crops.slice(0, 1000), { sowing: planted() }),
        created(crops.slice(1000), { sowing: planted() })
      ]);
    });

    it('never shares an entry between a sowing and a planting', () => {
      const [bought, sown] = [cropsOf(1), cropsOf(1)];

      expect(
        summary(
          cropStartChanges(
            [sowingOf(cropsOf(1))],
            confirmed(bought, planted()),
            ANA
          )
        )
      ).toEqual({
        ...NOTHING,
        created: [created(bought, { sowing: planted() })]
      });
      expect(
        summary(
          cropStartChanges([plantingOf(cropsOf(1))], confirmed(sown), ANA)
        )
      ).toEqual({ ...NOTHING, created: [created(sown)] });
    });
  });
});
