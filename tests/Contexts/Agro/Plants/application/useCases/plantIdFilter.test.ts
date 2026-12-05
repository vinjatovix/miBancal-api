import {
  composeIdFilter,
  normalizeIdFilter
} from '../../../../../../src/Contexts/Agro/Plants/application/useCases/plantIdFilter.js';

const A = '0190a6a0-0000-7000-8000-00000000000a';
const B = '0190a6a0-0000-7000-8000-00000000000b';
const C = '0190a6a0-0000-7000-8000-00000000000c';

describe('normalizeIdFilter', () => {
  it('turns eq into in with that one id', () => {
    expect(normalizeIdFilter({ id: { eq: A } })).toEqual({ id: { in: [A] } });
  });

  it('lower-cases, removes duplicates and sorts the ids', () => {
    const filter = normalizeIdFilter({
      id: { in: [C, A.toUpperCase(), B, A] }
    });

    expect(filter).toEqual({ id: { in: [A, B, C] } });
  });

  it('keeps the other filters', () => {
    const filter = normalizeIdFilter({
      id: { in: [B, A] },
      lifeCycle: { eq: 'annual' }
    });

    expect(filter).toEqual({
      id: { in: [A, B] },
      lifeCycle: { eq: 'annual' }
    });
  });

  it('leaves a filter without ids untouched', () => {
    const filter = { lifeCycle: { eq: 'annual' as const } };

    expect(normalizeIdFilter(filter)).toBe(filter);
  });
});

describe('composeIdFilter', () => {
  it('keeps the requested ids when no bookmark filter applies', () => {
    expect(composeIdFilter([A, B], undefined, [])).toEqual({ in: [A, B] });
  });

  it('takes the bookmarked plants when only bookmarked plants are asked for', () => {
    expect(composeIdFilter(undefined, true, [A, C])).toEqual({ in: [A, C] });
  });

  it('excludes the bookmarked plants when only plants not bookmarked are asked for', () => {
    expect(composeIdFilter(undefined, false, [A, C])).toEqual({ nin: [A, C] });
  });

  it('intersects the requested ids with the bookmarked plants', () => {
    expect(composeIdFilter([A, B], true, [B, C])).toEqual({ in: [B] });
  });

  it('answers an empty list when no requested plant is bookmarked', () => {
    expect(composeIdFilter([A], true, [C])).toEqual({ in: [] });
  });

  it('keeps the requested ids and excludes the bookmarked ones', () => {
    expect(composeIdFilter([A, B], false, [B])).toEqual({
      in: [A, B],
      nin: [B]
    });
  });

  it('compares bookmarked ids regardless of letter case', () => {
    expect(composeIdFilter([A, B], true, [B.toUpperCase()])).toEqual({
      in: [B]
    });
  });

  it('gives no id filter when nothing restricts the ids', () => {
    expect(composeIdFilter(undefined, undefined, [])).toBeUndefined();
  });
});
