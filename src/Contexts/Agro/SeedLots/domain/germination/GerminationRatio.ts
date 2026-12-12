export type GerminationCounts = {
  readonly sown: number;
  readonly germinated: number;
  readonly notGerminated: number;
  readonly pending: number;
  /** Absent while no seed has an outcome yet. */
  readonly percentage?: number;
};

export type HoleCount = {
  readonly holeId: string;
  readonly sown: number;
  readonly germinated: number;
};

export type SeedCount = {
  readonly sown: number;
  readonly germinated: number;
};

export type GerminationBatch = GerminationCounts & {
  readonly bedId: string;
  readonly sownAt: string;
  readonly holes?: readonly HoleCount[];
  readonly withoutHole?: SeedCount;
};

export type GerminationRatio = GerminationCounts & {
  readonly batches: readonly GerminationBatch[];
};

export type GerminationRatioOptions = {
  readonly withHoles: boolean;
};
