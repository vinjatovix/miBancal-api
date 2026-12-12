import type { CoordinatesPrimitives } from '../../../shared/domain/spatial/index.js';
import { addCivilDays, civilDaysInclusive } from '../../shared/domain/index.js';
import {
  ARCHIVE_WORK_PRIORITY,
  archiveChunk,
  type ArchiveChunk,
  type ArchiveMeasurements,
  type ArchiveWork
} from './ArchiveChunk.js';
import {
  AGRONOMIC_WINDOW_DAYS,
  type ArchiveHorizon
} from './ArchiveHorizon.js';

const LEGACY_WEATHER_MEASUREMENT_SET = 1;
export const WEATHER_MEASUREMENT_SET = 3;

export type WeatherCellPrimitives = {
  cell: string;
  coordinates: CoordinatesPrimitives;
  firstRequestedAt: Date;
  lastRequestedAt: Date;
  coveredFrom?: string;
  coveredTo?: string;
  lastBackfillAt?: Date;
  measurementSet?: number;
  extendedFrom?: string;
  recapturedFrom?: string;
};

type CoverageEdges = {
  coveredTo: string;
  agronomicFrom: string;
  temperaturesFrom: string;
};

type ChunkPlanner = (
  edges: CoverageEdges,
  horizon: ArchiveHorizon,
  chunkDays: number
) => ArchiveChunk;

const laterOf = (a: string, b: string): string => (a > b ? a : b);
const earlierOf = (a: string, b: string): string => (a < b ? a : b);
const oneYearBefore = (civilDay: string): string =>
  addCivilDays(civilDay, -(AGRONOMIC_WINDOW_DAYS - 1));
const chunkEndingAt = (to: string, chunkDays: number): string =>
  addCivilDays(to, -(chunkDays - 1));
const isAgronomicDay = (day: string, edges: CoverageEdges): boolean =>
  day >= edges.agronomicFrom;
const recaptureBoundary = (edges: CoverageEdges, to: string): string =>
  isAgronomicDay(to, edges) ? edges.agronomicFrom : edges.temperaturesFrom;
const recaptureMeasurements = (
  edges: CoverageEdges,
  to: string
): ArchiveMeasurements => (isAgronomicDay(to, edges) ? 'agronomic' : 'base');

export class WeatherCell {
  private state: WeatherCellPrimitives;

  private readonly pendingRules: Readonly<
    Record<ArchiveWork, (horizon: ArchiveHorizon) => boolean>
  > = {
    newDays: (horizon) => this.lagsBehind(horizon),
    firstYear: () => !this.hasCompleteFirstYear(),
    recapture: () => this.hasOutdatedMeasurementSet(),
    extension: (horizon) => this.reachesBackLessThan(horizon)
  };

  private readonly chunkPlanners: Readonly<Record<ArchiveWork, ChunkPlanner>> =
    {
      newDays: (edges, horizon, chunkDays) =>
        this.planNewDays(edges, horizon, chunkDays),
      firstYear: (edges, _horizon, chunkDays) =>
        this.planFirstYear(edges, chunkDays),
      recapture: (edges, _horizon, chunkDays) =>
        this.planRecapture(edges, chunkDays),
      extension: (edges, horizon, chunkDays) =>
        this.planExtension(edges, horizon, chunkDays)
    };

  private readonly completions: Readonly<
    Record<ArchiveWork, (chunk: ArchiveChunk) => WeatherCellPrimitives>
  > = {
    newDays: (chunk) => ({ ...this.state, coveredTo: chunk.to }),
    firstYear: (chunk) => this.withFirstYearChunk(chunk),
    recapture: (chunk) => this.withRecapturedChunk(chunk),
    extension: (chunk) => ({ ...this.state, extendedFrom: chunk.from })
  };

  private constructor(state: WeatherCellPrimitives) {
    this.state = state;
  }

  static fromPrimitives(primitives: WeatherCellPrimitives): WeatherCell {
    return new WeatherCell({ ...primitives });
  }

  get cell(): string {
    return this.state.cell;
  }

  get coordinates(): CoordinatesPrimitives {
    return this.state.coordinates;
  }

  get firstRequestedAt(): Date {
    return this.state.firstRequestedAt;
  }

  toPrimitives(): WeatherCellPrimitives {
    return { ...this.state };
  }

  pendingWork(horizon: ArchiveHorizon): ArchiveWork[] {
    return ARCHIVE_WORK_PRIORITY.filter((work) => this.needs(work, horizon));
  }

  needs(work: ArchiveWork, horizon: ArchiveHorizon): boolean {
    return this.pendingRules[work](horizon);
  }

  nextChunk(
    work: ArchiveWork,
    horizon: ArchiveHorizon,
    chunkDays: number
  ): ArchiveChunk | undefined {
    if (!this.needs(work, horizon)) {
      return undefined;
    }
    const edges = this.coverageEdges();
    if (edges === undefined) {
      return this.planFirstChunk(horizon, chunkDays);
    }
    return this.chunkPlanners[work](edges, horizon, chunkDays);
  }

  completeChunk(chunk: ArchiveChunk, now: Date): void {
    this.state = {
      ...this.completions[chunk.work](chunk),
      lastBackfillAt: now
    };
  }

  hasFiveYearHistory(horizon: ArchiveHorizon): boolean {
    const edges = this.coverageEdges();
    return (
      edges !== undefined &&
      edges.coveredTo >= horizon.latestFinalized &&
      this.hasCompleteFirstYear() &&
      edges.temperaturesFrom <= horizon.fiveYearStart
    );
  }

  private coverageEdges(): CoverageEdges | undefined {
    const { coveredTo, coveredFrom, extendedFrom } = this.state;
    if (coveredTo === undefined) {
      return undefined;
    }
    const agronomicFrom = coveredFrom ?? addCivilDays(coveredTo, 1);
    return {
      coveredTo,
      agronomicFrom,
      temperaturesFrom: extendedFrom ?? agronomicFrom
    };
  }

  private hasCompleteFirstYear(): boolean {
    const { coveredFrom, coveredTo } = this.state;
    return (
      coveredFrom !== undefined &&
      coveredTo !== undefined &&
      civilDaysInclusive(coveredFrom, coveredTo) >= AGRONOMIC_WINDOW_DAYS
    );
  }

  private lagsBehind(horizon: ArchiveHorizon): boolean {
    const { coveredTo } = this.state;
    return coveredTo !== undefined && coveredTo < horizon.latestFinalized;
  }

  private hasOutdatedMeasurementSet(): boolean {
    const { coveredTo, measurementSet = LEGACY_WEATHER_MEASUREMENT_SET } =
      this.state;
    return coveredTo !== undefined && measurementSet < WEATHER_MEASUREMENT_SET;
  }

  private reachesBackLessThan(horizon: ArchiveHorizon): boolean {
    const edges = this.coverageEdges();
    return (
      edges !== undefined &&
      this.hasCompleteFirstYear() &&
      edges.temperaturesFrom > horizon.fiveYearStart
    );
  }

  private planFirstChunk(
    horizon: ArchiveHorizon,
    chunkDays: number
  ): ArchiveChunk {
    const to = horizon.latestFinalized;
    return archiveChunk(
      'firstYear',
      laterOf(oneYearBefore(to), chunkEndingAt(to, chunkDays)),
      to
    );
  }

  private planNewDays(
    { coveredTo }: CoverageEdges,
    horizon: ArchiveHorizon,
    chunkDays: number
  ): ArchiveChunk {
    return archiveChunk(
      'newDays',
      addCivilDays(coveredTo, 1),
      earlierOf(addCivilDays(coveredTo, chunkDays), horizon.latestFinalized)
    );
  }

  private planFirstYear(
    { coveredTo, agronomicFrom }: CoverageEdges,
    chunkDays: number
  ): ArchiveChunk {
    const to = addCivilDays(agronomicFrom, -1);
    return archiveChunk(
      'firstYear',
      laterOf(oneYearBefore(coveredTo), chunkEndingAt(to, chunkDays)),
      to
    );
  }

  private planRecapture(edges: CoverageEdges, chunkDays: number): ArchiveChunk {
    const { recapturedFrom } = this.state;
    const to =
      recapturedFrom === undefined
        ? edges.coveredTo
        : addCivilDays(recapturedFrom, -1);
    return archiveChunk(
      'recapture',
      laterOf(chunkEndingAt(to, chunkDays), recaptureBoundary(edges, to)),
      to,
      recaptureMeasurements(edges, to)
    );
  }

  private planExtension(
    { temperaturesFrom }: CoverageEdges,
    horizon: ArchiveHorizon,
    chunkDays: number
  ): ArchiveChunk {
    const to = addCivilDays(temperaturesFrom, -1);
    return archiveChunk(
      'extension',
      laterOf(horizon.fiveYearStart, chunkEndingAt(to, chunkDays)),
      to
    );
  }

  private withFirstYearChunk(chunk: ArchiveChunk): WeatherCellPrimitives {
    if (this.state.coveredTo === undefined) {
      return {
        ...this.state,
        coveredFrom: chunk.from,
        coveredTo: chunk.to,
        measurementSet: WEATHER_MEASUREMENT_SET
      };
    }
    return { ...this.state, coveredFrom: chunk.from };
  }

  private withRecapturedChunk(chunk: ArchiveChunk): WeatherCellPrimitives {
    const { recapturedFrom: _previous, ...rest } = this.state;
    const oldestDay = this.coverageEdges()?.temperaturesFrom ?? chunk.from;
    if (chunk.from <= oldestDay) {
      return { ...rest, measurementSet: WEATHER_MEASUREMENT_SET };
    }
    return { ...rest, recapturedFrom: chunk.from };
  }
}
