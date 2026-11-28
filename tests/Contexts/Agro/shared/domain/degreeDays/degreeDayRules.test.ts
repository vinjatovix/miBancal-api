import {
  BASE_TEMPERATURE_RANGE,
  checkBaseTemperature,
  checkUpperCutoff,
  normaliseCitations,
  SOURCES_MAX,
  UPPER_CUTOFF_MAX,
  type RejectField
} from '../../../../../../src/Contexts/Agro/shared/domain/degreeDays/index.js';
import { TestError } from '../../../../../../src/shared/errors/index.js';

describe('degree day rules', () => {
  const rejectedFields = (check: (reject: RejectField) => void): string[] => {
    const fields: string[] = [];
    const reject: RejectField = (field) => {
      fields.push(field);
      throw new TestError(field);
    };

    try {
      check(reject);
    } catch (error) {
      if (!(error instanceof TestError)) throw error;
    }

    return fields;
  };

  describe('checkBaseTemperature', () => {
    it.each([BASE_TEMPERATURE_RANGE.min, 0, BASE_TEMPERATURE_RANGE.max])(
      'accepts %d',
      (value) => {
        expect(
          rejectedFields((reject) => checkBaseTemperature(value, reject))
        ).toEqual([]);
      }
    );

    it.each([-5.1, 35.1, Number.NaN, Number.POSITIVE_INFINITY])(
      'refuses %d naming the base temperature',
      (value) => {
        expect(
          rejectedFields((reject) => checkBaseTemperature(value, reject))
        ).toEqual(['baseTemperature']);
      }
    );
  });

  describe('checkUpperCutoff', () => {
    it('accepts the highest cut-off', () => {
      expect(
        rejectedFields((reject) =>
          checkUpperCutoff(UPPER_CUTOFF_MAX, 10, reject)
        )
      ).toEqual([]);
    });

    it.each([10, 9, 50.1, Number.NaN])(
      'refuses %d for a base of 10 naming the cut-off',
      (value) => {
        expect(
          rejectedFields((reject) => checkUpperCutoff(value, 10, reject))
        ).toEqual(['upperCutoff']);
      }
    );
  });

  describe('normaliseCitations', () => {
    const textThrough =
      (reject: RejectField) =>
      (value: string, field: string): string =>
        value.trim() || reject(field, 'cannot be blank');

    const refusedSources = (sources: string[]): string[] =>
      rejectedFields((reject) => {
        normaliseCitations(sources, textThrough(reject), reject);
      });

    const distinctSources = (count: number): string[] =>
      Array.from({ length: count }, (_value, index) => `Source ${index}`);

    it('keeps each citation as the text rule returns it for its own path', () => {
      expect(
        normaliseCitations(
          ['First, 2020', 'Second, 2021'],
          (value, field) => `${field}: ${value}`,
          (field) => {
            throw new TestError(field);
          }
        )
      ).toEqual(['sources.0: First, 2020', 'sources.1: Second, 2021']);
    });

    it('names the blank citation', () => {
      expect(refusedSources(['First', '   '])).toEqual(['sources.1']);
    });

    it('refuses a citation repeated in another case', () => {
      expect(refusedSources(['First, 2020', ' first, 2020 '])).toEqual([
        'sources'
      ]);
    });

    it('accepts as many citations as the limit', () => {
      expect(refusedSources(distinctSources(SOURCES_MAX))).toEqual([]);
    });

    it('refuses one citation past the limit', () => {
      expect(refusedSources(distinctSources(SOURCES_MAX + 1))).toEqual([
        'sources'
      ]);
    });
  });
});
