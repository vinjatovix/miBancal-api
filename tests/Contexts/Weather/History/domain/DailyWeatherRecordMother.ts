import {
  DailyWeatherRecord,
  type RawMeasurements
} from '../../../../../src/Contexts/Weather/History/domain/index.js';
import {
  addCivilDays,
  civilDaysInclusive
} from '../../../../../src/Contexts/Weather/shared/domain/index.js';
import { AgronomicMeasurementsMother } from '../../shared/domain/AgronomicMeasurementsMother.js';

type Temperature = { min?: number; max?: number; mean?: number };

export type DailyWeatherDaysSeed = {
  cell: string;
  from: string;
  to: string;
  temperatureOn?: (date: string) => Temperature;
  agronomic?: boolean;
  humidHours?: number;
};

const COORDINATES = { latitude: 40.4168, longitude: -3.7038 };
const CAPTURED_AT = new Date('2026-11-01T00:00:00.000Z');
const TIMEZONE = 'Europe/Madrid';

const constantTemperature = (): Temperature => ({ min: 8, max: 18, mean: 13 });

const measurementsOn = (
  date: string,
  temperatureOn: (date: string) => Temperature,
  agronomic: boolean,
  humidHours: number | undefined
): RawMeasurements => ({
  temperature: temperatureOn(date),
  precipitationTotal: 1.2,
  ...(humidHours !== undefined ? { humidHours } : {}),
  ...(agronomic ? { agronomy: AgronomicMeasurementsMother.stored() } : {})
});

export const DailyWeatherRecordMother = {
  between: ({
    cell,
    from,
    to,
    temperatureOn = constantTemperature,
    agronomic = false,
    humidHours
  }: DailyWeatherDaysSeed): DailyWeatherRecord[] =>
    Array.from({ length: civilDaysInclusive(from, to) }, (_, index) => {
      const date = addCivilDays(from, index);
      return DailyWeatherRecord.capture({
        cell,
        date,
        coordinates: COORDINATES,
        measurements: measurementsOn(
          date,
          temperatureOn,
          agronomic,
          humidHours
        ),
        timezone: TIMEZONE,
        source: 'archive',
        clock: () => CAPTURED_AT
      });
    }),

  withHumidHours: (hours: number, date = '2026-11-01'): DailyWeatherRecord =>
    DailyWeatherRecord.capture({
      cell: 'ezdpye',
      date,
      coordinates: COORDINATES,
      measurements: measurementsOn(date, constantTemperature, false, hours),
      timezone: TIMEZONE,
      source: 'archive',
      clock: () => CAPTURED_AT
    })
};
