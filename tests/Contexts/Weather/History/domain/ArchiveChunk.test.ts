import { describe, expect, it } from '@jest/globals';

import {
  archiveChunk,
  measurementsFor
} from '../../../../../src/Contexts/Weather/History/domain/index.js';

describe('ArchiveChunk', () => {
  it('asks only for base measurements on the five-year extension', () => {
    expect(measurementsFor('extension')).toBe('base');
  });

  it.each(['newDays', 'firstYear', 'recapture'] as const)(
    'asks for the agronomic measurements on %s work',
    (work) => {
      expect(measurementsFor(work)).toBe('agronomic');
    }
  );

  it.each(['agronomic', 'base'] as const)(
    'keeps the %s measurements a re-capture chunk is planned with',
    (measurements) => {
      expect(
        archiveChunk('recapture', '2024-01-01', '2024-03-30', measurements)
          .measurements
      ).toBe(measurements);
    }
  );

  it('plans the other works with their own measurements', () => {
    expect(archiveChunk('extension', '2024-01-01', '2024-03-30')).toEqual({
      work: 'extension',
      from: '2024-01-01',
      to: '2024-03-30',
      measurements: 'base'
    });
  });
});
