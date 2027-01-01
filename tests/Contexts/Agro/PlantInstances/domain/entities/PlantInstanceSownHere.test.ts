import { randomBedId } from '../../../../../../src/Contexts/Agro/Beds/domain/BedId.js';
import { PlantInstance } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/entities/PlantInstance.js';
import {
  type CropEnding,
  CropEndReason,
  type PlantInstanceDetailChanges
} from '../../../../../../src/Contexts/Agro/PlantInstances/domain/entities/types/index.js';
import { DomainConflictException } from '../../../../../../src/Contexts/shared/domain/errors/index.js';
import { CalendarDate } from '../../../../../../src/shared/domain/value-objects/index.js';
import { domainErrorFields } from '../../../../../shared/domain/errors/domainErrorFields.js';
import { PlantInstanceMother } from '../mothers/PlantInstanceMother.js';

const SOWN = '2026-03-01';
const NOON = new Date('2026-06-10T12:00:00.000Z');
const LAST_STARTED = '2026-06-11';
const NOT_STARTED = '2026-06-12';
const ACTOR = 'someone-else';

const sownOn = (day: string): CalendarDate => PlantInstanceMother.sownOn(day);

const PLANTED = '2026-04-01';

const seedling = () => PlantInstanceMother.seedlingRecord(PLANTED);
const becomesSeedling = {
  boughtSeedling: { plantedAt: CalendarDate.parse(PLANTED, 'plantedAt') }
};

const changed = (
  crop: PlantInstance,
  changes: PlantInstanceDetailChanges
): PlantInstance => {
  crop.updateDetails(changes, ACTOR, NOON);

  return crop;
};

describe('PlantInstance sown in the garden', () => {
  describe('state', () => {
    it('keeps the confirmation through primitives', () => {
      const primitives = PlantInstanceMother.sownHere().toPrimitives();

      expect(primitives.sownHere).toBe(true);
      expect(PlantInstance.fromPrimitives(primitives).toPrimitives()).toEqual(
        primitives
      );
    });

    it('has no field nor start without the confirmation', () => {
      const crop = PlantInstanceMother.create();

      expect(crop.toPrimitives()).not.toHaveProperty('sownHere');
      expect(crop.start).toBeUndefined();
    });

    it('is refused on a bought seedling and on a crop that arrived', () => {
      const days = { sownAt: SOWN, plantedAt: '2026-04-01' };
      const arrival = { sownAt: SOWN, arrivedAt: '2026-04-01' };

      expect(
        domainErrorFields(() =>
          PlantInstanceMother.boughtSeedling(days, { sownHere: true })
        )
      ).toEqual(['sownHere']);
      expect(
        domainErrorFields(() =>
          PlantInstanceMother.arrived(arrival, { sownHere: true })
        )
      ).toEqual(['sownHere']);
    });

    it('is refused on a stored bought seedling', () => {
      const stored = PlantInstanceMother.boughtSeedling({
        sownAt: SOWN,
        plantedAt: '2026-04-01'
      }).toPrimitives();

      expect(
        domainErrorFields(() =>
          PlantInstance.fromPrimitives({ ...stored, sownHere: true })
        )
      ).toEqual(['sownHere']);
    });
  });

  describe('day of a new crop', () => {
    it('is refused when it has not started anywhere on Earth', () => {
      const crop = PlantInstanceMother.sownHere({
        sownAt: sownOn(NOT_STARTED)
      });

      expect(
        domainErrorFields(() => crop.assertConfirmedSowingStarted(NOON))
      ).toEqual(['sownHere']);
    });

    it.each([
      ['the last day that has started', { sownHere: true, day: LAST_STARTED }],
      [
        'a later day without confirmation',
        { sownHere: false, day: NOT_STARTED }
      ]
    ])('accepts %s', (_case, { sownHere, day }) => {
      const crop = PlantInstanceMother.create({
        sownAt: sownOn(day),
        ...(sownHere && { sownHere: true })
      });

      expect(() => crop.assertConfirmedSowingStarted(NOON)).not.toThrow();
    });
  });

  describe('sowing', () => {
    it('is in its bed while it has not moved', () => {
      const crop = PlantInstanceMother.sownHere();

      expect(crop.start).toEqual({
        type: 'sowing',
        bedId: crop.bedId,
        day: crop.sownAt
      });
    });

    it.each([
      ['later', ['2026-04-01', '2026-05-01']],
      ['on the day of the sowing', [SOWN]]
    ])('stays in the first bed after a move %s', (_case, days) => {
      const tray = randomBedId();
      const crop = PlantInstanceMother.withTransplants(
        [tray, randomBedId(), randomBedId()],
        days,
        { sownHere: true }
      );

      expect(crop.start).toEqual({
        type: 'sowing',
        bedId: tray,
        day: sownOn(SOWN)
      });
    });
  });

  describe('correction', () => {
    it('counts as a change by itself', () => {
      const crop = changed(PlantInstanceMother.create(), { sownHere: true });

      expect(crop.sownHere).toBe(true);
      expect(crop.metadata).toMatchObject({
        updatedAt: NOON,
        updatedBy: ACTOR
      });
    });

    it('changes nothing when it is absent or repeated', () => {
      const crop = PlantInstanceMother.sownHere();
      const before = crop.toPrimitives();

      changed(crop, {});
      changed(crop, { sownHere: true });

      expect(crop.toPrimitives()).toEqual(before);
    });

    it('takes the confirmation back with false', () => {
      const crop = changed(PlantInstanceMother.sownHere(), { sownHere: false });

      expect(crop.toPrimitives()).not.toHaveProperty('sownHere');
      expect(crop.metadata.updatedBy).toBe(ACTOR);
    });

    it('loses the confirmation when it becomes a bought seedling', () => {
      const crop = changed(PlantInstanceMother.sownHere(), becomesSeedling);

      expect(crop.sownHere).toBeUndefined();
      expect(crop.boughtSeedling).toEqual(seedling());
    });

    it('accepts the confirmation of a bought seedling that stops being one', () => {
      const crop = changed(
        PlantInstanceMother.create({ boughtSeedling: seedling() }),
        { boughtSeedling: null, sownHere: true }
      );

      expect(crop.sownHere).toBe(true);
      expect(crop.boughtSeedling).toBeUndefined();
    });

    it.each<[string, PlantInstance, PlantInstanceDetailChanges, string]>([
      [
        'with a bought seedling in the same request',
        PlantInstanceMother.sownHere(),
        { sownHere: true, ...becomesSeedling },
        'sownHere'
      ],
      [
        'of a stored bought seedling',
        PlantInstanceMother.create({ boughtSeedling: seedling() }),
        { sownHere: true },
        'sownHere'
      ],
      [
        'with a day that has not started',
        PlantInstanceMother.sownHere(),
        { sownHere: true, sownAt: sownOn(NOT_STARTED) },
        'sownHere'
      ],
      [
        'of a crop whose day has not started',
        PlantInstanceMother.create({ sownAt: sownOn(NOT_STARTED) }),
        { sownHere: true },
        'sownHere'
      ],
      [
        'of the day alone to one that has not started',
        PlantInstanceMother.sownHere(),
        { sownAt: sownOn(NOT_STARTED) },
        'sownAt'
      ]
    ])('is refused %s', (_case, crop, changes, field) => {
      const before = crop.toPrimitives();

      expect(domainErrorFields(() => changed(crop, changes))).toEqual([field]);
      expect(crop.toPrimitives()).toEqual(before);
    });

    it('accepts a day that has not started when the confirmation is taken back', () => {
      const crop = changed(PlantInstanceMother.sownHere(), {
        sownHere: false,
        sownAt: sownOn(NOT_STARTED)
      });

      expect(crop.sownAt).toEqual(sownOn(NOT_STARTED));
      expect(crop.start).toBeUndefined();
    });

    it('does not check the day on a change of the notes', () => {
      const crop = PlantInstanceMother.sownHere({
        sownAt: sownOn(NOT_STARTED)
      });

      expect(changed(crop, { notes: 'Two rows' }).notes).toBe('Two rows');
    });

    it('is refused on a removed crop', () => {
      expect(() =>
        changed(PlantInstanceMother.removed(), { sownHere: true })
      ).toThrow(DomainConflictException);
    });
  });

  describe('end of the crop', () => {
    const removedAs = (reason: CropEnding['reason']): PlantInstance => {
      const crop = PlantInstanceMother.sownHere();
      crop.markAsRemoved({ reason }, ACTOR, NOON);

      return crop;
    };

    it.each([
      CropEndReason.HARVESTED,
      CropEndReason.DEAD,
      CropEndReason.NOT_GERMINATED,
      CropEndReason.THINNED
    ] as const)('keeps the confirmation when it ends as %s', (reason) => {
      expect(removedAs(reason).sownHere).toBe(true);
    });

    it('loses the confirmation when it was a mistake', () => {
      expect(removedAs(CropEndReason.MISTAKE).start).toBeUndefined();
    });
  });

  it('keeps the sowing after a transplant', () => {
    const crop = PlantInstanceMother.sownHere();
    const { start } = crop;

    crop.transplantTo(
      {
        from: { bedId: crop.bedId },
        to: { bedId: randomBedId() },
        position: undefined,
        on: CalendarDate.parse('2026-05-01', 'transplantedAt')
      },
      ACTOR,
      NOON
    );

    expect(crop.start).toEqual(start);
  });
});
