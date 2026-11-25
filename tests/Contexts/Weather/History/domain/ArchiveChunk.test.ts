import { describe, expect, it } from '@jest/globals';

import { measurementsFor } from '../../../../../src/Contexts/Weather/History/domain/index.js';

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
});
