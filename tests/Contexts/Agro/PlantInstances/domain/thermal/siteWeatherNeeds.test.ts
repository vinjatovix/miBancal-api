import type { Bed } from '../../../../../../src/Contexts/Agro/Beds/domain/entities/Bed.js';
import type { PlantInstance } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/entities/PlantInstance.js';
import { siteWeatherNeedsOf } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/thermal/index.js';
import type { PlantThermal } from '../../../../../../src/Contexts/Agro/Plants/domain/value-objects/PlantThermal.js';
import {
  PlantThermalBuilder,
  ThermalMilestoneMother
} from '../../../Plants/domain/mothers/PlantThermalBuilder.js';
import { PlantInstanceMother } from '../mothers/PlantInstanceMother.js';
import { TransplantRecordMother } from '../mothers/TransplantRecordMother.js';
import { CropPlacesMother } from './CropPlacesMother.js';

const fromSowing = PlantThermalBuilder.tomato()
  .withMilestones([ThermalMilestoneMother.floweringFromSowing()])
  .build();
const fromTransplant = PlantThermalBuilder.tomato()
  .withMilestones([ThermalMilestoneMother.harvestFromTransplant()])
  .build();

describe('siteWeatherNeedsOf', () => {
  const siteA = CropPlacesMother.site(40.4, -3.7);
  const siteB = CropPlacesMother.site(43.3, -8.4);
  const bedA = CropPlacesMother.gardenBed(siteA);
  const bedB = CropPlacesMother.gardenBed(siteB);
  const places = CropPlacesMother.places([bedA, bedB], [siteA, siteB]);

  const needsOf = (crop: PlantInstance, thermal: PlantThermal) =>
    siteWeatherNeedsOf({ crop, thermal, places }).map(
      ({ siteId, pastFrom }) => ({ siteId, pastFrom: pastFrom?.toString() })
    );

  const seedlingIn = (bed: Bed, plantedAt = '2026-05-10'): PlantInstance =>
    PlantInstanceMother.boughtSeedling(
      { plantedAt, sownAt: '2026-03-25' },
      { bedId: bed.id }
    );

  it('needs the weather of a crop sown in place from its sowing day', () => {
    const crop = PlantInstanceMother.create({
      bedId: bedA.id,
      sownAt: PlantInstanceMother.sownOn('2026-03-25')
    });

    expect(needsOf(crop, fromSowing)).toEqual([
      { siteId: siteA.id, pastFrom: '2026-03-25' }
    ]);
  });

  it('needs the planting site weather from the sowing day for a sowing milestone', () => {
    expect(needsOf(seedlingIn(bedA), fromSowing)).toEqual([
      { siteId: siteA.id, pastFrom: '2026-03-25' }
    ]);
  });

  it('needs the weather of the new garden from the sowing day of a crop handed over', () => {
    const arrived = PlantInstanceMother.arrived(
      { arrivedAt: '2026-05-12', sownAt: '2026-03-25' },
      { bedId: bedA.id }
    );

    expect(needsOf(arrived, fromSowing)).toEqual([
      { siteId: siteA.id, pastFrom: '2026-03-25' }
    ]);
    expect(needsOf(arrived, fromTransplant)).toEqual([
      { siteId: siteA.id, pastFrom: '2026-05-12' }
    ]);
  });

  it('needs no nursery weather for a window starting on the planting day', () => {
    expect(needsOf(seedlingIn(bedA), fromTransplant)).toEqual([
      { siteId: siteA.id, pastFrom: '2026-05-10' }
    ]);
  });

  it('merges the nursery need with the needs of the first bed site', () => {
    const crop = PlantInstanceMother.boughtSeedling(
      { plantedAt: '2026-05-10', sownAt: '2026-03-25' },
      {
        bedId: bedB.id,
        transplants: [
          TransplantRecordMother.between(bedA.id, bedB.id, '2026-06-01', {
            withoutLocations: true
          })
        ]
      }
    );

    expect(needsOf(crop, fromSowing)).toEqual([
      { siteId: siteB.id, pastFrom: '2026-06-01' },
      { siteId: siteA.id, pastFrom: '2026-03-25' }
    ]);
  });

  it('needs the nursery weather already passed for a seedling planted in the future', () => {
    expect(needsOf(seedlingIn(bedA, '2099-01-01'), fromSowing)).toEqual([
      { siteId: siteA.id, pastFrom: '2026-03-25' }
    ]);
  });
});
