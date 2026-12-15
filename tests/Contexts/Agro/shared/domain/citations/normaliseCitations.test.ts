import {
  normaliseCitations,
  SOURCES_MAX,
  type RejectField
} from '../../../../../../src/Contexts/Agro/shared/domain/citations/index.js';
import { TestError } from '../../../../../../src/shared/errors/index.js';
import { rejectedFields } from '../rejectedFields.js';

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
