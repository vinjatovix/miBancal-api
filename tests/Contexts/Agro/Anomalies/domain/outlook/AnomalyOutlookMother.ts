import type {
  Attention,
  AvailableAnomalyOutlook,
  OutlookCropItem,
  OutlookEmergenceEntry,
  OutlookFavourableEntry
} from '../../../../../../src/Contexts/Agro/Anomalies/domain/outlook/index.js';
import { random } from '../../../../shared/fixtures/random.js';
import {
  date,
  EmergenceWindowMother,
  flight,
  reached
} from './attention/EmergenceWindowMother.js';

const cropItem = (): OutlookCropItem => ({
  plantInstanceId: random.uuid(),
  bedId: random.uuid(),
  plantId: random.uuid(),
  plantSlug: 'zanahoria',
  warnings: []
});

export const cropItems = (count: number): OutlookCropItem[] =>
  Array.from({ length: count }, cropItem);

export const windowEntry = (
  slug: string,
  attention: Attention,
  crops = 1
): OutlookEmergenceEntry => ({
  ...EmergenceWindowMother.withFlights(
    flight('underway', reached('start', '2026-03-05'))
  ),
  slug,
  affectedCrops: cropItems(crops),
  remedies: [],
  attention
});

export const favourableEntry = (
  slug: string,
  attention: Attention,
  crops = 1
): OutlookFavourableEntry => ({
  slug,
  name: slug,
  category: 'pest',
  consecutiveDays: 2,
  approximate: false,
  daysWithoutWeather: 0,
  days: [],
  stretches: [],
  affectedCrops: cropItems(crops),
  remedies: [],
  attention
});

export const AnomalyOutlookMother = {
  with: ({
    emergenceWindows = [],
    favourableConditions = []
  }: {
    emergenceWindows?: OutlookEmergenceEntry[];
    favourableConditions?: OutlookFavourableEntry[];
  }): AvailableAnomalyOutlook => ({
    status: 'available',
    asOf: date('2026-06-21'),
    hemisphere: 'north',
    emergenceWindows,
    favourableConditions,
    cropsWithoutAnomalyList: []
  })
};
