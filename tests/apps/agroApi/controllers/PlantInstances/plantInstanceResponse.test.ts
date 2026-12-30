import { toPlantInstanceResponse } from '../../../../../src/apps/agroApi/controllers/PlantInstances/plantInstanceResponse.js';
import { plantInstanceResponseSchema } from '../../../../../src/apps/agroApi/controllers/PlantInstances/responseSchemas.js';
import { UnavailableReason } from '../../../../../src/Contexts/Agro/PlantInstances/domain/thermal/index.js';
import { plantInstanceDomainMapper } from '../../../../../src/Contexts/Agro/PlantInstances/mappers/plantInstanceDomainMapper.js';
import { ThermalMilestoneName } from '../../../../../src/Contexts/Agro/Plants/domain/entities/types/ThermalMilestoneName.js';
import { ThermalOriginEvent } from '../../../../../src/Contexts/Agro/Plants/domain/entities/types/ThermalOriginEvent.js';
import { PlantInstanceMother } from '../../../../Contexts/Agro/PlantInstances/domain/mothers/PlantInstanceMother.js';
import { day } from '../../../../Contexts/Agro/shared/domain/siteWeather/SiteWeatherMother.js';

describe('toPlantInstanceResponse', () => {
  const crop = PlantInstanceMother.create();

  it('answers the crop as stored when no progress was asked', () => {
    expect(toPlantInstanceResponse({ crop })).toEqual(
      plantInstanceDomainMapper.toPrimitives(crop)
    );
    expect(toPlantInstanceResponse({ crop })).not.toHaveProperty(
      'thermalProgress'
    );
  });

  it('answers a confirmed sowing as true and leaves it out of the others', () => {
    const confirmed = plantInstanceResponseSchema.parse(
      toPlantInstanceResponse({ crop: PlantInstanceMother.sownHere() })
    );

    expect(confirmed.sownHere).toBe(true);
    expect(toPlantInstanceResponse({ crop })).not.toHaveProperty('sownHere');
  });

  it('adds only the progress, rounded and with calendar days', () => {
    const response = toPlantInstanceResponse({
      crop,
      thermalProgress: {
        status: 'tracked',
        asOf: day('2026-06-21'),
        milestones: [
          {
            milestone: ThermalMilestoneName.HARVEST,
            fromEvent: ThermalOriginEvent.SOWING,
            targetGdd: 1_000.04,
            approximate: false,
            state: 'counting',
            countsFrom: day('2026-06-01'),
            countsFromEstimated: false,
            accumulatedGdd: 312.456,
            percent: 31,
            projection: { kind: 'forecast', expectedAt: day('2026-07-01') }
          }
        ],
        warnings: [],
        daysIndoors: 0,
        daysWithoutWeather: 0
      }
    });

    const { thermalProgress, ...rest } = response;

    expect(rest).toEqual(plantInstanceDomainMapper.toPrimitives(crop));
    expect(thermalProgress).toEqual({
      status: 'tracked',
      asOf: '2026-06-21',
      milestones: [
        {
          milestone: 'harvest',
          fromEvent: 'sowing',
          targetGdd: 1_000,
          approximate: false,
          state: 'counting',
          countsFrom: '2026-06-01',
          accumulatedGdd: 312.5,
          percent: 31,
          projection: { kind: 'forecast', expectedAt: '2026-07-01' }
        }
      ],
      warnings: [],
      daysIndoors: 0,
      daysWithoutWeather: 0
    });
  });

  it('answers an unavailable progress with its reason only', () => {
    expect(
      toPlantInstanceResponse({
        crop,
        thermalProgress: {
          status: 'unavailable',
          reason: UnavailableReason.noThermalProfile
        }
      }).thermalProgress
    ).toEqual({ status: 'unavailable', reason: 'noThermalProfile' });
  });

  it.each([
    [true, { arrivedAt: '2026-05-12', sownAtEstimated: true }],
    [false, { arrivedAt: '2026-05-12' }]
  ])(
    'answers how a crop arrived, with an estimated sowing day: %s',
    (sownAtEstimated, arrival) => {
      const arrived = PlantInstanceMother.arrived({
        sownAt: '2026-03-01',
        arrivedAt: '2026-05-12',
        sownAtEstimated
      });
      const response = toPlantInstanceResponse({ crop: arrived });

      expect(response.arrival).toStrictEqual(arrival);
      expect(() => plantInstanceResponseSchema.parse(response)).not.toThrow();
      expect(toPlantInstanceResponse({ crop })).not.toHaveProperty('arrival');
    }
  );

  it('answers the lot, the hole and the germination day only when they are set', () => {
    const sown = PlantInstanceMother.sownFromLot({
      germinatedAt: PlantInstanceMother.germinatedOn('2026-03-09')
    });

    expect(toPlantInstanceResponse({ crop: sown })).toMatchObject({
      seedLotId: sown.seedLotId,
      holeId: sown.holeId,
      germinatedAt: '2026-03-09'
    });
    for (const field of ['seedLotId', 'holeId', 'germinatedAt']) {
      expect(toPlantInstanceResponse({ crop })).not.toHaveProperty(field);
    }
  });
});
