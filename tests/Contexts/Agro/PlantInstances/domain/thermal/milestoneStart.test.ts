import { milestoneStart } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/thermal/index.js';
import { ThermalOriginEvent } from '../../../../../../src/Contexts/Agro/Plants/domain/entities/types/ThermalOriginEvent.js';
import { PlantInstanceMother } from '../mothers/PlantInstanceMother.js';
import { TransplantRecordMother } from '../mothers/TransplantRecordMother.js';
import { CropPlacesMother } from './CropPlacesMother.js';

const SOWN_AT = '2026-03-01';

describe('milestoneStart', () => {
  const site = CropPlacesMother.site();
  const seedbed = CropPlacesMother.seedbed(site);
  const otherSeedbed = CropPlacesMother.seedbed(site);
  const garden = CropPlacesMother.gardenBed(site);
  const otherGarden = CropPlacesMother.gardenBed(site);
  const { bedsById } = CropPlacesMother.places([
    seedbed,
    otherSeedbed,
    garden,
    otherGarden
  ]);

  const sownIn = (bedId = garden.id) =>
    PlantInstanceMother.create({
      bedId,
      sownAt: PlantInstanceMother.sownOn(SOWN_AT)
    });

  const movedThrough = (
    beds: readonly (typeof garden)[],
    days: readonly string[]
  ) =>
    PlantInstanceMother.create({
      bedId: beds.at(-1)?.id ?? garden.id,
      sownAt: PlantInstanceMother.sownOn(SOWN_AT),
      transplants: days.map((on, index) =>
        TransplantRecordMother.between(
          beds[index]?.id ?? garden.id,
          beds[index + 1]?.id ?? garden.id,
          on
        )
      )
    });

  const startOf = (
    fromEvent: ThermalOriginEvent,
    crop: ReturnType<typeof sownIn>
  ): string | undefined => {
    const start = milestoneStart(fromEvent, crop, bedsById);
    return start.state === 'started'
      ? start.countsFrom.toString()
      : start.state;
  };

  it('starts a sowing milestone on the sowing day', () => {
    const crop = movedThrough([seedbed, garden], ['2026-04-15']);

    expect(startOf(ThermalOriginEvent.SOWING, crop)).toBe(SOWN_AT);
  });

  it('starts a transplant milestone on the sowing day for a crop sown in a garden bed and never moved', () => {
    expect(startOf(ThermalOriginEvent.TRANSPLANT, sownIn())).toBe(SOWN_AT);
  });

  it('starts a transplant milestone on the move from a seedbed into the garden', () => {
    const crop = movedThrough([seedbed, garden], ['2026-04-15']);

    expect(startOf(ThermalOriginEvent.TRANSPLANT, crop)).toBe('2026-04-15');
  });

  it('starts on the move into the garden after pricking out between seedbeds', () => {
    const crop = movedThrough(
      [seedbed, otherSeedbed, garden],
      ['2026-03-20', '2026-04-15']
    );

    expect(startOf(ThermalOriginEvent.TRANSPLANT, crop)).toBe('2026-04-15');
  });

  it('keeps the first garden day when the crop later moves to another garden bed', () => {
    const crop = movedThrough(
      [seedbed, garden, otherGarden],
      ['2026-04-15', '2026-05-10']
    );

    expect(startOf(ThermalOriginEvent.TRANSPLANT, crop)).toBe('2026-04-15');
  });

  it('counts from sowing for a crop sown in a garden bed and moved to another garden bed', () => {
    const crop = movedThrough([garden, otherGarden], ['2026-05-10']);

    expect(startOf(ThermalOriginEvent.TRANSPLANT, crop)).toBe(SOWN_AT);
  });

  it('waits for a transplant while the crop has only been in seedbeds', () => {
    const crop = movedThrough([seedbed, otherSeedbed], ['2026-03-20']);

    expect(startOf(ThermalOriginEvent.TRANSPLANT, crop)).toBe(
      'awaitingTransplant'
    );
  });

  it('treats a bed that could not be found as not a seedbed', () => {
    const unknown = CropPlacesMother.seedbed(site);

    expect(startOf(ThermalOriginEvent.TRANSPLANT, sownIn(unknown.id))).toBe(
      SOWN_AT
    );
  });

  const estimatedFlagOf = (
    fromEvent: ThermalOriginEvent,
    crop: ReturnType<typeof sownIn>
  ): boolean | undefined => {
    const start = milestoneStart(fromEvent, crop, bedsById);
    return start.state === 'started' ? start.countsFromEstimated : undefined;
  };

  describe('a crop that arrived with a handover', () => {
    const arrivedIn = (bed: typeof garden, sownAtEstimated: boolean) =>
      PlantInstanceMother.arrived(
        { arrivedAt: '2026-05-12', sownAt: SOWN_AT, sownAtEstimated },
        { bedId: bed.id }
      );

    it.each([true, false])(
      'starts a sowing milestone on the sowing day, with the mark at %s',
      (sownAtEstimated) => {
        const crop = arrivedIn(garden, sownAtEstimated);

        expect(startOf(ThermalOriginEvent.SOWING, crop)).toBe(SOWN_AT);
        expect(estimatedFlagOf(ThermalOriginEvent.SOWING, crop)).toBe(
          sownAtEstimated
        );
      }
    );

    it('starts a transplant milestone on the arrival, without a label', () => {
      const crop = arrivedIn(garden, true);

      expect(startOf(ThermalOriginEvent.TRANSPLANT, crop)).toBe('2026-05-12');
      expect(estimatedFlagOf(ThermalOriginEvent.TRANSPLANT, crop)).toBe(false);
    });

    it('awaits a transplant in a seedbed until it moves out', () => {
      expect(
        startOf(ThermalOriginEvent.TRANSPLANT, arrivedIn(seedbed, false))
      ).toBe('awaitingTransplant');

      const moved = PlantInstanceMother.withTransplants(
        [seedbed.id, garden.id],
        ['2026-05-20'],
        {
          sownAt: PlantInstanceMother.sownOn(SOWN_AT),
          arrival: PlantInstanceMother.arrivalRecord('2026-05-12')
        }
      );

      expect(startOf(ThermalOriginEvent.TRANSPLANT, moved)).toBe('2026-05-20');
    });
  });

  describe('a bought seedling', () => {
    const seedling = (bed: typeof garden, sownAtEstimated: boolean) =>
      PlantInstanceMother.boughtSeedling(
        { plantedAt: '2026-05-10', sownAt: SOWN_AT, sownAtEstimated },
        { bedId: bed.id }
      );

    it('starts a sowing milestone on the sowing day, labelled when estimated', () => {
      const crop = seedling(garden, true);

      expect(startOf(ThermalOriginEvent.SOWING, crop)).toBe(SOWN_AT);
      expect(estimatedFlagOf(ThermalOriginEvent.SOWING, crop)).toBe(true);
    });

    it('does not label a sowing milestone whose sowing day was recorded', () => {
      expect(
        estimatedFlagOf(ThermalOriginEvent.SOWING, seedling(garden, false))
      ).toBe(false);
    });

    it('starts a transplant milestone on the planting day without a label', () => {
      const crop = seedling(garden, true);

      expect(startOf(ThermalOriginEvent.TRANSPLANT, crop)).toBe('2026-05-10');
      expect(estimatedFlagOf(ThermalOriginEvent.TRANSPLANT, crop)).toBe(false);
    });

    it('awaits a transplant while planted in a seedbed and never moved', () => {
      expect(
        startOf(ThermalOriginEvent.TRANSPLANT, seedling(seedbed, false))
      ).toBe('awaitingTransplant');
    });

    it('never labels the milestones of a crop sown in place', () => {
      expect(estimatedFlagOf(ThermalOriginEvent.SOWING, sownIn())).toBe(false);
      expect(estimatedFlagOf(ThermalOriginEvent.TRANSPLANT, sownIn())).toBe(
        false
      );
    });
  });
});
