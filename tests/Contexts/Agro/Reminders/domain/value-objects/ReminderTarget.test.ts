import {
  type BedId,
  randomBedId
} from '../../../../../../src/Contexts/Agro/Beds/domain/BedId.js';
import {
  type PlantInstanceId,
  randomPlantInstanceId
} from '../../../../../../src/Contexts/Agro/PlantInstances/domain/PlantInstanceId.js';
import type { ReminderScope } from '../../../../../../src/Contexts/Agro/Reminders/domain/entities/types/ReminderScope.js';
import {
  type CropView,
  ReminderTarget
} from '../../../../../../src/Contexts/Agro/Reminders/domain/value-objects/ReminderTarget.js';
import { MAX_CROP_SET } from '../../../../../../src/Contexts/Agro/shared/domain/cropSet.js';
import {
  DomainConflictException,
  type DomainException,
  DomainNotFoundException,
  InvalidArgumentException
} from '../../../../../../src/Contexts/shared/domain/errors/index.js';
import { invalidArgumentErrorsOf } from '../../../../../Contexts/shared/fixtures/invalidArgumentErrorsOf.js';

const cropIds = (count: number): PlantInstanceId[] =>
  Array.from({ length: count }, () => randomPlantInstanceId());

const oneCrop = () => [randomPlantInstanceId()] as const;
const twoCrops = () =>
  [randomPlantInstanceId(), randomPlantInstanceId()] as const;
const threeCrops = () =>
  [
    randomPlantInstanceId(),
    randomPlantInstanceId(),
    randomPlantInstanceId()
  ] as const;
const fourCrops = () =>
  [
    randomPlantInstanceId(),
    randomPlantInstanceId(),
    randomPlantInstanceId(),
    randomPlantInstanceId()
  ] as const;

type ThreeCrops = ReturnType<typeof threeCrops>;

const growingIn = (bedId: BedId, id: PlantInstanceId): CropView => ({
  id,
  bedId,
  growing: true
});

const rejectionOf = (run: () => unknown): DomainException => {
  try {
    run();
  } catch (error) {
    return error as DomainException;
  }

  throw new Error('expected a rejection');
};

const cropsTarget = (
  bedId: BedId,
  ids: readonly PlantInstanceId[]
): ReminderTarget =>
  ReminderTarget.fromPrimitives({
    scope: 'crops',
    bedId,
    plantInstanceIds: ids
  });

describe('ReminderTarget', () => {
  describe('bed', () => {
    it('should point at the bed only', () => {
      const bedId = randomBedId();

      const target = ReminderTarget.bed(bedId);

      expect(target.toPrimitives()).toEqual({ scope: 'bed', bedId });
      expect(target.plantInstanceIds).toBeUndefined();
    });
  });

  describe('crops', () => {
    it('should keep the crops in the order they were asked for', () => {
      const bedId = randomBedId();
      const ids = threeCrops();
      const found = [ids[2], ids[0], ids[1]].map((id) => growingIn(bedId, id));

      const target = ReminderTarget.crops(bedId, ids, found);

      expect(target.toPrimitives()).toEqual({
        scope: 'crops',
        bedId,
        plantInstanceIds: ids
      });
    });

    it('should hold a single plant as a set of one', () => {
      const bedId = randomBedId();
      const [id] = oneCrop();

      const target = ReminderTarget.crops(bedId, [id], [growingIn(bedId, id)]);

      expect(target.plantInstanceIds).toEqual([id]);
    });

    it('should name every missing crop by its position', () => {
      const bedId = randomBedId();
      const ids = fourCrops();

      const rejection = rejectionOf(() =>
        ReminderTarget.crops(bedId, ids, [
          growingIn(bedId, ids[0]),
          growingIn(bedId, ids[2])
        ])
      );

      expect(rejection).toBeInstanceOf(DomainNotFoundException);
      expect(rejection.errors).toEqual({
        'plantInstanceIds.1': 'not found',
        'plantInstanceIds.3': 'not found'
      });
      expect(rejection.message).toContain(ids[1]);
      expect(rejection.message).toContain(ids[3]);
    });

    it('should name every crop that lives in another bed', () => {
      const bedId = randomBedId();
      const ids = threeCrops();

      const rejection = rejectionOf(() =>
        ReminderTarget.crops(bedId, ids, [
          growingIn(randomBedId(), ids[0]),
          growingIn(bedId, ids[1]),
          growingIn(randomBedId(), ids[2])
        ])
      );

      expect(rejection).toBeInstanceOf(InvalidArgumentException);
      expect(rejection.errors).toEqual({
        'plantInstanceIds.0': 'must live in the reminder bed',
        'plantInstanceIds.2': 'must live in the reminder bed'
      });
    });

    it('should name every crop that no longer grows', () => {
      const bedId = randomBedId();
      const ids = threeCrops();

      const rejection = rejectionOf(() =>
        ReminderTarget.crops(bedId, ids, [
          growingIn(bedId, ids[0]),
          { id: ids[1], bedId, growing: false },
          { id: ids[2], bedId, growing: false }
        ])
      );

      expect(rejection).toBeInstanceOf(DomainConflictException);
      expect(rejection.errors).toEqual({
        'plantInstanceIds.1': 'no longer grows: it is harvested or dead',
        'plantInstanceIds.2': 'no longer grows: it is harvested or dead'
      });
    });

    it.each([
      {
        faults: 'a missing crop, one in another bed and one harvested',
        found: (bedId: BedId, ids: ThreeCrops): CropView[] => [
          growingIn(randomBedId(), ids[1]),
          { id: ids[2], bedId, growing: false }
        ],
        kind: DomainNotFoundException,
        key: 'plantInstanceIds.0'
      },
      {
        faults: 'a crop in another bed and one harvested',
        found: (bedId: BedId, ids: ThreeCrops): CropView[] => [
          growingIn(bedId, ids[0]),
          growingIn(randomBedId(), ids[1]),
          { id: ids[2], bedId, growing: false }
        ],
        kind: InvalidArgumentException,
        key: 'plantInstanceIds.1'
      }
    ])(
      'should report only the first kind of fault with $faults',
      ({ found, kind, key }) => {
        const bedId = randomBedId();
        const ids = threeCrops();

        const rejection = rejectionOf(() =>
          ReminderTarget.crops(bedId, ids, found(bedId, ids))
        );

        expect(rejection).toBeInstanceOf(kind);
        expect(Object.keys(rejection.errors ?? {})).toEqual([key]);
      }
    );

    it('should name each repeated crop at the position of the repeat', () => {
      const bedId = randomBedId();
      const [a, b] = twoCrops();

      const errors = invalidArgumentErrorsOf(() =>
        ReminderTarget.crops(
          bedId,
          [a, b, a],
          [growingIn(bedId, a), growingIn(bedId, b)]
        )
      );

      expect(errors).toEqual({ 'plantInstanceIds.2': 'is repeated' });
    });

    it('should reject an empty set', () => {
      const errors = invalidArgumentErrorsOf(() =>
        ReminderTarget.crops(randomBedId(), [], [])
      );

      expect(errors).toEqual({
        plantInstanceIds: 'must hold at least one crop'
      });
    });
  });

  describe('fromPrimitives', () => {
    it('should rebuild a stored set without checking whether its crops grow', () => {
      const bedId = randomBedId();
      const ids = twoCrops();

      const target = cropsTarget(bedId, ids);

      expect(target.toPrimitives()).toEqual({
        scope: 'crops',
        bedId,
        plantInstanceIds: ids
      });
    });

    it('should reject a stored target with an unknown scope', () => {
      const errors = invalidArgumentErrorsOf(() =>
        ReminderTarget.fromPrimitives({
          scope: 'invalid' as unknown as ReminderScope,
          bedId: randomBedId()
        })
      );

      expect(errors).toEqual({
        scope: 'must be one of: bed, crops'
      });
    });

    it('should reject a crop target without a set', () => {
      const errors = invalidArgumentErrorsOf(() =>
        ReminderTarget.fromPrimitives({ scope: 'crops', bedId: randomBedId() })
      );

      expect(errors).toEqual({
        plantInstanceIds: 'is required when the scope is crops'
      });
    });

    it('should reject an empty stored set', () => {
      const errors = invalidArgumentErrorsOf(() =>
        cropsTarget(randomBedId(), [])
      );

      expect(errors).toEqual({
        plantInstanceIds: 'must hold at least one crop'
      });
    });

    it('should reject a stored set larger than the limit', () => {
      const errors = invalidArgumentErrorsOf(() =>
        cropsTarget(randomBedId(), cropIds(MAX_CROP_SET + 1))
      );

      expect(errors).toEqual({
        plantInstanceIds: `must hold at most ${MAX_CROP_SET} crops`
      });
    });

    it('should reject a stored set with a repeated crop', () => {
      const [a, b] = twoCrops();

      const errors = invalidArgumentErrorsOf(() =>
        cropsTarget(randomBedId(), [a, b, b])
      );

      expect(errors).toEqual({ 'plantInstanceIds.2': 'is repeated' });
    });

    it('should reject a bed target that names crops', () => {
      const errors = invalidArgumentErrorsOf(() =>
        ReminderTarget.fromPrimitives({
          scope: 'bed',
          bedId: randomBedId(),
          plantInstanceIds: oneCrop()
        })
      );

      expect(errors).toEqual({
        plantInstanceIds: 'must be absent when the scope is bed'
      });
    });

    it('should serve a copy of the set that cannot change the target', () => {
      const ids = twoCrops();
      const target = cropsTarget(randomBedId(), ids);

      const primitives = target.toPrimitives();
      expect(primitives.scope).toBe('crops');
      if (primitives.scope !== 'crops') {
        throw new Error('Expected crops target primitives');
      }
      primitives.plantInstanceIds.pop();

      expect(target.plantInstanceIds).toEqual(ids);
    });
  });

  describe('being about the same thing as another target', () => {
    const bedId = randomBedId();
    const [a, b, c] = threeCrops();

    it('should hold for the same bed only', () => {
      const target = ReminderTarget.bed(bedId);

      expect(target.isSameAs(ReminderTarget.bed(bedId))).toBe(true);
      expect(target.isSameAs(ReminderTarget.bed(randomBedId()))).toBe(false);
    });

    it('should hold for the same crops in any order, planned in any bed', () => {
      const target = cropsTarget(bedId, [a, b, c]);

      expect(target.isSameAs(cropsTarget(randomBedId(), [c, a, b]))).toBe(true);
    });

    it.each([
      ['a smaller set', [a, b]],
      ['a larger set', [a, b, c, randomPlantInstanceId()]],
      ['a set with another crop', [a, b, randomPlantInstanceId()]]
    ])('should not hold for %s', (_case, ids) => {
      expect(
        cropsTarget(bedId, [a, b, c]).isSameAs(cropsTarget(bedId, ids))
      ).toBe(false);
    });

    it('should never hold between a bed and a set of its crops', () => {
      const bed = ReminderTarget.bed(bedId);
      const set = cropsTarget(bedId, [a]);

      expect(bed.isSameAs(set)).toBe(false);
      expect(set.isSameAs(bed)).toBe(false);
    });
  });

  describe('keeping', () => {
    const [north, south] = [randomBedId(), randomBedId()];
    const [a, b, c] = threeCrops();
    const set = cropsTarget(north, [a, b, c]);

    const livingIn = (bedId: BedId, ...ids: PlantInstanceId[]) =>
      ids.map((id) => ({ id, bedId }));

    it.each([
      [
        'the whole set, in its order',
        livingIn(north, c, a, b),
        [{ bedId: north, ids: [a, b, c] }]
      ],
      [
        'the crops that are left',
        livingIn(north, c, a),
        [{ bedId: north, ids: [a, c] }]
      ],
      [
        'the set in the bed it moved to',
        livingIn(south, a, b, c),
        [{ bedId: south, ids: [a, b, c] }]
      ],
      [
        'one target per bed of a set that was split',
        [...livingIn(south, b), ...livingIn(north, a, c)],
        [
          { bedId: north, ids: [a, c] },
          { bedId: south, ids: [b] }
        ]
      ],
      [
        'nothing when only other crops are left',
        livingIn(north, randomPlantInstanceId()),
        []
      ]
    ])('should give %s', (_case, living, expected) => {
      expect(
        set.keeping(living).map((target) => target.toPrimitives())
      ).toEqual(
        expected.map(({ bedId, ids }) => ({
          scope: 'crops',
          bedId,
          plantInstanceIds: ids
        }))
      );
    });

    it('should give nothing for a bed', () => {
      expect(ReminderTarget.bed(north).keeping(livingIn(north, a))).toEqual([]);
    });
  });

  describe('following its crops', () => {
    const inBed = (
      bedId: BedId,
      ids: readonly PlantInstanceId[],
      growing = true
    ): CropView[] => ids.map((id) => ({ id, bedId, growing }));

    const placementOf = (
      target: ReminderTarget,
      crops: readonly CropView[]
    ): { target: unknown; parts: unknown[] } | 'unchanged' => {
      const placement = target.following(crops);

      return placement.kind === 'unchanged'
        ? 'unchanged'
        : {
            target: placement.target.toPrimitives(),
            parts: placement.parts.map((part) => part.toPrimitives())
          };
    };

    const setIn = (bedId: BedId, plantInstanceIds: PlantInstanceId[]) => ({
      scope: 'crops',
      bedId,
      plantInstanceIds
    });

    it('should keep the crops that stay and separate those that moved', () => {
      const [home, other] = [randomBedId(), randomBedId()];
      const ids = cropIds(20);
      const [moved, stay] = [ids.slice(0, 5), ids.slice(5)];

      expect(
        placementOf(cropsTarget(home, ids), [
          ...inBed(other, moved),
          ...inBed(home, stay)
        ])
      ).toEqual({ target: setIn(home, stay), parts: [setIn(other, moved)] });
    });

    it('should go whole with its crops, in their order', () => {
      const [home, other] = [randomBedId(), randomBedId()];
      const ids = cropIds(20);

      expect(
        placementOf(cropsTarget(home, ids), inBed(other, ids.toReversed()))
      ).toEqual({ target: setIn(other, ids), parts: [] });
    });

    it('should go with the first growing crop when all leave for several beds', () => {
      const [home, first, second] = [
        randomBedId(),
        randomBedId(),
        randomBedId()
      ];
      const ids = cropIds(20);
      const [toFirst, toSecond] = [ids.slice(0, 12), ids.slice(12)];

      expect(
        placementOf(cropsTarget(home, ids), [
          ...inBed(second, toSecond),
          ...inBed(first, toFirst)
        ])
      ).toEqual({
        target: setIn(first, toFirst),
        parts: [setIn(second, toSecond)]
      });
    });

    it('should look for the first growing crop and not for the first crop', () => {
      const [home, first, second] = [
        randomBedId(),
        randomBedId(),
        randomBedId()
      ];
      const [dead, inSecond, inFirst] = threeCrops();

      expect(
        placementOf(cropsTarget(home, [dead, inSecond, inFirst]), [
          ...inBed(first, [dead], false),
          ...inBed(second, [inSecond]),
          ...inBed(first, [inFirst])
        ])
      ).toEqual({
        target: setIn(second, [inSecond]),
        parts: [setIn(first, [dead, inFirst])]
      });
    });

    it('should leave behind the crops of a bed where none grows', () => {
      const [home, other] = [randomBedId(), randomBedId()];
      const ids = cropIds(20);
      const [harvested, moved] = [ids.slice(0, 15), ids.slice(15)];

      expect(
        placementOf(cropsTarget(home, ids), [
          ...inBed(home, harvested, false),
          ...inBed(other, moved)
        ])
      ).toEqual({ target: setIn(other, moved), parts: [] });
    });

    it('should keep the harvested crops next to those that still grow', () => {
      const [home, other] = [randomBedId(), randomBedId()];
      const ids = cropIds(20);
      const growing = ids.slice(0, 10);
      const harvested = ids.slice(10, 15);
      const moved = ids.slice(15);

      expect(
        placementOf(cropsTarget(home, ids), [
          ...inBed(home, growing),
          ...inBed(home, harvested, false),
          ...inBed(other, moved)
        ])
      ).toEqual({
        target: setIn(home, [...growing, ...harvested]),
        parts: [setIn(other, moved)]
      });
    });

    it('should keep every group when no crop grows, and follow the first crop', () => {
      const [home, first, second] = [
        randomBedId(),
        randomBedId(),
        randomBedId()
      ];
      const [one, two] = twoCrops();

      expect(
        placementOf(cropsTarget(home, [one, two]), [
          ...inBed(second, [two], false),
          ...inBed(first, [one], false)
        ])
      ).toEqual({
        target: setIn(first, [one]),
        parts: [setIn(second, [two])]
      });
    });

    it('should count a crop that is not stored as finished in its own bed', () => {
      const [home, other] = [randomBedId(), randomBedId()];
      const [missing, moved] = twoCrops();

      expect(
        placementOf(cropsTarget(home, [missing, moved]), inBed(other, [moved]))
      ).toEqual({ target: setIn(other, [moved]), parts: [] });
      expect(placementOf(cropsTarget(home, [missing]), [])).toBe('unchanged');
    });

    it('should follow a crop that comes back', () => {
      const [home, other] = [randomBedId(), randomBedId()];
      const ids = cropIds(2);

      expect(placementOf(cropsTarget(other, ids), inBed(home, ids))).toEqual({
        target: setIn(home, ids),
        parts: []
      });
    });

    it('should change nothing when it is applied again', () => {
      const [home, other] = [randomBedId(), randomBedId()];
      const [moved, stays, harvested] = threeCrops();
      const crops = [
        ...inBed(other, [moved]),
        ...inBed(home, [stays]),
        ...inBed(home, [harvested], false)
      ];
      const placement = cropsTarget(home, [moved, stays, harvested]).following(
        crops
      );
      if (placement.kind === 'unchanged') throw new Error('expected a move');

      for (const target of [placement.target, ...placement.parts]) {
        expect(placementOf(target, crops)).toBe('unchanged');
      }
    });

    it('should never move a bed', () => {
      const [home, other] = [randomBedId(), randomBedId()];

      expect(
        placementOf(ReminderTarget.bed(home), inBed(other, cropIds(2)))
      ).toBe('unchanged');
    });
  });

  describe('release', () => {
    it('should leave a bed target untouched', () => {
      const release = ReminderTarget.bed(randomBedId()).release(cropIds(1));

      expect(release).toEqual({ kind: 'untouched' });
    });

    it('should leave a set that holds none of the crops untouched', () => {
      const target = cropsTarget(randomBedId(), cropIds(2));

      expect(target.release(cropIds(1))).toEqual({ kind: 'untouched' });
    });

    it('should shrink the set to the remaining crops, in order', () => {
      const bedId = randomBedId();
      const [a, b, c, d] = fourCrops();
      const target = cropsTarget(bedId, [a, b, c, d]);

      const release = target.release([c, a]);

      expect(release.kind).toBe('shrunk');
      if (release.kind !== 'shrunk') {
        throw new Error('Expected release kind to be shrunk');
      }
      expect(release.target.toPrimitives()).toEqual({
        scope: 'crops',
        bedId,
        plantInstanceIds: [b, d]
      });
      expect(target.plantInstanceIds).toEqual([a, b, c, d]);
    });

    it('should report the set emptied when its last crops go, keeping it as it was', () => {
      const ids = twoCrops();
      const target = cropsTarget(randomBedId(), ids);

      const release = target.release([...ids, randomPlantInstanceId()]);

      expect(release).toEqual({ kind: 'emptied' });
      expect(target.plantInstanceIds).toEqual(ids);
    });
  });
});
