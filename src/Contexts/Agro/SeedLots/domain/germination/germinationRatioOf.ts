import type {
  GerminationBatch,
  GerminationCounts,
  GerminationRatio,
  GerminationRatioOptions,
  HoleCount,
  SeedCount
} from './GerminationRatio.js';
import type { SownSeed } from './SownSeed.js';

type Outcome = 'germinated' | 'notGerminated' | 'pending' | 'sownOnly';

// A thinned seedling was pulled out after it sprouted, recorded day or not.
const outcomeOf = (seed: SownSeed): Outcome => {
  if (seed.germinatedAt !== undefined || seed.endReason === 'thinned') {
    return 'germinated';
  }
  if (seed.endReason === 'not_germinated') return 'notGerminated';
  if (!seed.removed && seed.seeded) return 'pending';

  return 'sownOnly';
};

const isGerminated = (seed: SownSeed): boolean =>
  outcomeOf(seed) === 'germinated';

const countOf = (seeds: readonly SownSeed[], outcome: Outcome): number =>
  seeds.filter((seed) => outcomeOf(seed) === outcome).length;

const percentageOf = (
  germinated: number,
  notGerminated: number
): Pick<GerminationCounts, 'percentage'> => {
  const decided = germinated + notGerminated;

  return decided === 0
    ? {}
    : { percentage: Math.round((germinated * 1000) / decided) / 10 };
};

const countsOf = (seeds: readonly SownSeed[]): GerminationCounts => {
  const germinated = countOf(seeds, 'germinated');
  const notGerminated = countOf(seeds, 'notGerminated');

  return {
    sown: seeds.length,
    germinated,
    notGerminated,
    pending: countOf(seeds, 'pending'),
    ...percentageOf(germinated, notGerminated)
  };
};

const seedCountOf = (seeds: readonly SownSeed[]): SeedCount => ({
  sown: seeds.length,
  germinated: seeds.filter(isGerminated).length
});

const groupBy = <K>(
  seeds: readonly SownSeed[],
  keyOf: (seed: SownSeed) => K
): Map<K, SownSeed[]> => {
  const groups = new Map<K, SownSeed[]>();
  for (const seed of seeds) {
    const key = keyOf(seed);
    const group = groups.get(key) ?? [];
    group.push(seed);
    groups.set(key, group);
  }

  return groups;
};

const compareText = (a: string, b: string): number =>
  a < b ? -1 : Number(a > b);

const holeBreakdownOf = (
  seeds: readonly SownSeed[]
): Pick<GerminationBatch, 'holes' | 'withoutHole'> => {
  const byHole = groupBy(seeds, (seed) => seed.holeId);
  const unholed = byHole.get(undefined) ?? [];
  const holes: HoleCount[] = [...byHole.entries()]
    .flatMap(([holeId, inHole]) =>
      holeId === undefined ? [] : [{ holeId, ...seedCountOf(inHole) }]
    )
    .sort((a, b) => compareText(a.holeId, b.holeId));

  return {
    holes,
    ...(unholed.length > 0 && { withoutHole: seedCountOf(unholed) })
  };
};

type SowingBatch = {
  readonly bedId: string;
  readonly sownAt: string;
  readonly seeds: SownSeed[];
};

const sowingBatchesOf = (seeds: readonly SownSeed[]): SowingBatch[] => {
  const batches = new Map<string, SowingBatch>();
  for (const seed of seeds) {
    const key = `${seed.sowingBedId}|${seed.sownAt}`;
    const batch = batches.get(key) ?? {
      bedId: seed.sowingBedId,
      sownAt: seed.sownAt,
      seeds: []
    };
    batch.seeds.push(seed);
    batches.set(key, batch);
  }

  return [...batches.values()];
};

const batchOf = (
  { bedId, sownAt, seeds }: SowingBatch,
  { withHoles }: GerminationRatioOptions
): GerminationBatch => ({
  bedId,
  sownAt,
  ...countsOf(seeds),
  ...(withHoles && holeBreakdownOf(seeds))
});

const byLatestSowingThenBed = (
  a: GerminationBatch,
  b: GerminationBatch
): number => compareText(b.sownAt, a.sownAt) || compareText(a.bedId, b.bedId);

/**
 * Seeds of one lot, counted for the whole lot and per batch: the bed where
 * they were sown and the sowing day.
 */
export const germinationRatioOf = (
  seeds: readonly SownSeed[],
  options: GerminationRatioOptions
): GerminationRatio => ({
  ...countsOf(seeds),
  batches: sowingBatchesOf(seeds)
    .map((batch) => batchOf(batch, options))
    .sort(byLatestSowingThenBed)
});
