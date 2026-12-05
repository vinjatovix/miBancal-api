import { describe, expect, it } from '@jest/globals';

import {
  EMPTY_WEATHER_VARIABLE_SELECTION,
  selectAgronomicFields,
  type WeatherVariable
} from '../../../../../src/Contexts/Weather/shared/domain/index.js';
import { AgronomicMeasurementsMother } from './AgronomicMeasurementsMother.js';

const selection = (
  ...variables: WeatherVariable[]
): ReadonlySet<WeatherVariable> => new Set(variables);

describe('selectAgronomicFields', () => {
  it('returns nothing for an empty selection', () => {
    expect(
      selectAgronomicFields(
        AgronomicMeasurementsMother.full(),
        EMPTY_WEATHER_VARIABLE_SELECTION
      )
    ).toEqual({});
  });

  it('returns only the selected fields', () => {
    const source = AgronomicMeasurementsMother.full();

    expect(
      selectAgronomicFields(source, selection('et0', 'soilMoisture'))
    ).toEqual({ et0: source.et0, soilMoisture: source.soilMoisture });
  });

  it('omits a selected field that has no value for the day', () => {
    const fields = selectAgronomicFields(
      { et0: 2.34 },
      selection('et0', 'vpd', 'moon')
    );

    expect(fields).toEqual({ et0: 2.34 });
    expect(Object.keys(fields)).toEqual(['et0']);
  });

  it('includes moon data when it is selected and present', () => {
    const fields = selectAgronomicFields(
      { moon: { phase: 0.25 } },
      selection('moon')
    );

    expect(fields).toEqual({ moon: { phase: 0.25 } });
  });
});
