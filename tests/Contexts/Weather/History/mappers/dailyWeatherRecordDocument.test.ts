import { describe, expect, it } from '@jest/globals';

import {
  fromDailyWeatherDocument,
  toDailyWeatherDocument
} from '../../../../../src/Contexts/Weather/History/mappers/dailyWeatherRecordDocument.js';
import { DailyWeatherRecordMother } from '../domain/DailyWeatherRecordMother.js';

describe('dailyWeatherRecordDocument', () => {
  it('writes the humid hours at the top level of the document', () => {
    const document = toDailyWeatherDocument(
      DailyWeatherRecordMother.withHumidHours(7)
    );

    expect(document.humidHours).toBe(7);
    expect(document.agronomy).toBeUndefined();
  });

  it('omits the humid hours when the day has none', () => {
    const [record] = DailyWeatherRecordMother.between({
      cell: 'ezdpye',
      from: '2026-11-01',
      to: '2026-11-01'
    });

    expect(record).toBeDefined();
    expect(record && 'humidHours' in toDailyWeatherDocument(record)).toBe(
      false
    );
  });

  it('reads the humid hours back from a stored document', () => {
    const document = toDailyWeatherDocument(
      DailyWeatherRecordMother.withHumidHours(0)
    );

    expect(fromDailyWeatherDocument(document).humidHours).toBe(0);
  });

  it('reads a stored document without humid hours without them', () => {
    const withoutHumidHours = toDailyWeatherDocument(
      DailyWeatherRecordMother.withHumidHours(4)
    );
    delete withoutHumidHours.humidHours;

    const record = fromDailyWeatherDocument(withoutHumidHours);

    expect(record.humidHours).toBeUndefined();
    expect('humidHours' in record.toPrimitives()).toBe(false);
  });
});
