import { layoutDigest } from '../../../../../../src/Contexts/Agro/Locations/application/useCases/layoutDigest.js';
import { CropGrowthStatus } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/entities/types/index.js';
import type { PlantInstanceOutline } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/repositories/interfaces/PlantInstanceRepository.js';
import { random } from '../../../../shared/fixtures/random.js';

type BedVersion = { id: string; version: number };

const bed = (overrides: Partial<BedVersion> = {}): BedVersion => ({
  id: random.uuid(),
  version: 0,
  ...overrides
});

const outline = (
  bedId: string,
  overrides: Partial<PlantInstanceOutline> = {}
): PlantInstanceOutline => ({
  id: random.uuid(),
  bedId,
  plantId: random.uuid(),
  growthStatus: CropGrowthStatus.GROWING,
  version: 0,
  sownAt: '2026-03-01',
  ...overrides
});

const bumped = <T extends { version: number }>(item: T, by = 1): T => ({
  ...item,
  version: item.version + by
});

describe('layoutDigest', () => {
  const first = bed();
  const second = bed();
  const beds = [first, second];
  const crop = outline(first.id);
  const other = outline(first.id);
  const crops = [crop, other];
  const digestNow = layoutDigest(beds, crops);

  it('is zero for a location without beds', () => {
    expect(layoutDigest([], [])).toBe(0);
  });

  it('is the same for the same beds and crops', () => {
    expect(layoutDigest(beds, crops)).toBe(digestNow);
  });

  it('does not depend on the order the beds come in', () => {
    expect(layoutDigest([second, first], crops)).toBe(digestNow);
  });

  it.each([
    [
      'a crop is added',
      (): number => layoutDigest(beds, [...crops, outline(second.id)])
    ],
    ['a crop is removed', (): number => layoutDigest(beds, [crop])],
    [
      'a crop moves to another bed',
      (): number => layoutDigest(beds, [{ ...crop, bedId: second.id }, other])
    ],
    [
      'a crop version is bumped',
      (): number => layoutDigest(beds, [bumped(crop), other])
    ],
    ['a bed is added', (): number => layoutDigest([...beds, bed()], crops)],
    ['a bed is removed', (): number => layoutDigest([first], crops)],
    [
      'a bed version is bumped',
      (): number => layoutDigest([first, bumped(second)], crops)
    ],
    [
      'one crop is removed and another placed',
      (): number => layoutDigest(beds, [crop, outline(first.id)])
    ]
  ])('changes when %s', (_change, digestAfter) => {
    expect(digestAfter()).not.toBe(digestNow);
  });

  it('tells two bumps on one crop from one bump on each of two crops', () => {
    const twiceOnOne = layoutDigest(beds, [bumped(crop, 2), other]);
    const onceOnEach = layoutDigest(beds, [bumped(crop), bumped(other)]);

    expect(twiceOnOne).not.toBe(onceOnEach);
  });

  it('is a non-negative safe integer below 2^48', () => {
    expect(Number.isSafeInteger(digestNow)).toBe(true);
    expect(digestNow).toBeGreaterThanOrEqual(0);
    expect(digestNow).toBeLessThan(2 ** 48);
  });
});
