import {
  affectedCropsOf,
  cropsWithoutAnomalyList,
  OutlookCropWarning,
  riskCropsOf
} from '../../../../../../../src/Contexts/Agro/Anomalies/domain/outlook/index.js';
import { ThermalWarning } from '../../../../../../../src/Contexts/Agro/PlantInstances/domain/thermal/types/ThermalCodes.js';
import { OutlookCropMother } from './OutlookCropMother.js';

const PEST = 'mosca-de-la-zanahoria';

const idsOf = (items: readonly { plantInstanceId: string }[]): string[] =>
  items.map(({ plantInstanceId }) => plantInstanceId);

describe('outlook crops', () => {
  it('leaves out crops in an indoor bed', () => {
    const outdoor = OutlookCropMother.of({ environment: 'outdoor' });
    const indoor = OutlookCropMother.of({ environment: 'indoor' });

    expect(
      idsOf(affectedCropsOf(PEST, riskCropsOf([outdoor, indoor])))
    ).toEqual([outdoor.plantInstanceId]);
  });

  it('warns a greenhouse crop and no outdoor crop or crop without an environment', () => {
    const bedId = '00000000-0000-4000-8000-000000000001';
    const greenhouse = OutlookCropMother.of({
      bedId,
      plantInstanceId: '00000000-0000-4000-8000-00000000000a',
      environment: 'greenhouse'
    });
    const outdoor = OutlookCropMother.of({
      bedId,
      plantInstanceId: '00000000-0000-4000-8000-00000000000b',
      environment: 'outdoor'
    });
    const unstated = OutlookCropMother.of({
      bedId,
      plantInstanceId: '00000000-0000-4000-8000-00000000000c'
    });

    expect(
      affectedCropsOf(PEST, riskCropsOf([greenhouse, outdoor, unstated])).map(
        ({ warnings }) => warnings
      )
    ).toEqual([['greenhouse'], [], []]);
  });

  it('keeps only the crops whose plant names the anomaly', () => {
    const carrot = OutlookCropMother.of();
    const tomato = OutlookCropMother.of({
      plantSlug: 'tomate',
      anomalies: ['mildiu-de-la-tomatera']
    });

    expect(idsOf(affectedCropsOf(PEST, riskCropsOf([carrot, tomato])))).toEqual(
      [carrot.plantInstanceId]
    );
  });

  it('lists two crops of the same plant in two beds, each with its bed', () => {
    const plantId = '00000000-0000-4000-8000-0000000000f1';
    const first = OutlookCropMother.of({
      plantId,
      bedId: '00000000-0000-4000-8000-000000000001'
    });
    const second = OutlookCropMother.of({
      plantId,
      bedId: '00000000-0000-4000-8000-000000000002'
    });

    expect(
      affectedCropsOf(PEST, riskCropsOf([second, first])).map(
        ({ plantInstanceId, bedId }) => [plantInstanceId, bedId]
      )
    ).toEqual([
      [first.plantInstanceId, first.bedId],
      [second.plantInstanceId, second.bedId]
    ]);
  });

  it('orders the crops by bed, then by crop, whatever the input order', () => {
    const firstBed = '00000000-0000-4000-8000-000000000001';
    const secondBed = '00000000-0000-4000-8000-000000000002';
    const crops = [
      OutlookCropMother.of({ bedId: secondBed, plantInstanceId: 'c-1' }),
      OutlookCropMother.of({ bedId: firstBed, plantInstanceId: 'c-3' }),
      OutlookCropMother.of({ bedId: firstBed, plantInstanceId: 'c-2' })
    ];

    expect(idsOf(affectedCropsOf(PEST, riskCropsOf(crops)))).toEqual([
      'c-2',
      'c-3',
      'c-1'
    ]);
  });

  it('carries only the crop, its bed, its plant and the warnings', () => {
    const crop = OutlookCropMother.of({ environment: 'outdoor' });

    expect(affectedCropsOf(PEST, riskCropsOf([crop]))).toStrictEqual([
      {
        plantInstanceId: crop.plantInstanceId,
        bedId: crop.bedId,
        plantId: crop.plantId,
        plantSlug: crop.plantSlug,
        warnings: []
      }
    ]);
  });

  it('uses the same greenhouse code as the crop thermal progress', () => {
    expect(OutlookCropWarning.greenhouse).toBe(ThermalWarning.greenhouse);
  });

  describe('crops without an anomaly list', () => {
    it('keeps the crops whose plant has no list or an empty one', () => {
      const bedId = '00000000-0000-4000-8000-000000000001';
      const withoutList = OutlookCropMother.withoutList({
        bedId,
        plantInstanceId: 'c-1'
      });
      const emptyList = OutlookCropMother.of({
        bedId,
        plantInstanceId: 'c-2',
        anomalies: []
      });

      expect(
        idsOf(cropsWithoutAnomalyList(riskCropsOf([emptyList, withoutList])))
      ).toEqual(['c-1', 'c-2']);
    });

    it('leaves out a crop whose plant names only anomalies without a weather model', () => {
      const curated = OutlookCropMother.of({ anomalies: ['clorosis'] });

      expect(cropsWithoutAnomalyList(riskCropsOf([curated]))).toEqual([]);
      expect(affectedCropsOf(PEST, riskCropsOf([curated]))).toEqual([]);
    });

    it('leaves out an indoor crop and warns a greenhouse one', () => {
      const indoor = OutlookCropMother.withoutList({ environment: 'indoor' });
      const greenhouse = OutlookCropMother.withoutList({
        environment: 'greenhouse'
      });

      expect(
        cropsWithoutAnomalyList(riskCropsOf([indoor, greenhouse]))
      ).toStrictEqual([
        {
          plantInstanceId: greenhouse.plantInstanceId,
          bedId: greenhouse.bedId,
          plantId: greenhouse.plantId,
          plantSlug: greenhouse.plantSlug,
          warnings: ['greenhouse']
        }
      ]);
    });

    it('orders them by bed, then by crop', () => {
      const crops = [
        OutlookCropMother.withoutList({ bedId: 'b-2', plantInstanceId: 'c-1' }),
        OutlookCropMother.withoutList({ bedId: 'b-1', plantInstanceId: 'c-2' })
      ];

      expect(idsOf(cropsWithoutAnomalyList(riskCropsOf(crops)))).toEqual([
        'c-2',
        'c-1'
      ]);
    });
  });
});
